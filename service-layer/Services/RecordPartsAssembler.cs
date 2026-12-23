using Aviv_Service.Models;
using Aviv_Service.Utils;

namespace Aviv_Service.Services;

/// <summary>
/// החלקים שכל assembler מרכיב אותו דבר מתוך שורות הפרוצדורות (T-12): מכשירים, ימים, פנימיות, המאשר וקובץ האישור.
/// TI-7: ToInstitutes משמש היום רק את 04 ויושב כאן ליד אחיו.
/// </summary>
public static class RecordPartsAssembler
{
    /// <summary>
    /// מזהי המכשירים של שורת תנאים אחת (D-2). בלי שורה – לרשומה אין חלון היתר (W-4), והרשימה ריקה.
    /// E-8: מזהים בלבד; השם נבנה ב-SP_AVIV_GET_DEVICES והקליינט מאתר אותו ברשימת המכשירים שבידו.
    /// </summary>
    public static List<int> ToDeviceIds(ILookup<int, DeviceRow> devicesByConditionsRowId, int? conditionsRowId)
    {
        if (conditionsRowId is not int rowId)
        {
            return [];
        }

        return devicesByConditionsRowId[rowId]
            .Select(device => device.DeviceId)
            .ToList();
    }

    /// <summary>
    /// ימי השבוע של שורת תנאים אחת (W-2), 1 = ראשון עד 7 = שבת, בסדר השבוע. בלי שורה – לרשומה אין חלון היתר (W-4), והרשימה ריקה.
    /// </summary>
    public static List<int> ToDayNumbers(ILookup<int, DayRow> daysByConditionsRowId, int? conditionsRowId)
    {
        if (conditionsRowId is not int rowId)
        {
            return [];
        }

        return daysByConditionsRowId[rowId]
            .Select(day => day.NumbDayOfWeek)
            .OrderBy(dayNumber => dayNumber)
            .ToList();
    }

    public static List<LookupItemDto> ToInstitutes(IEnumerable<InstituteRow> institutes)
    {
        return institutes
            .Select(institute => new LookupItemDto { Id = institute.InstituteId, Name = institute.InstituteName })
            .ToList();
    }

    /// <summary>I-22: השם מגיע מהפרוצדורה (JOIN ל-A_WORKERS); ריק כשאין שורת ייחוס (C-8). התפקיד לא מצורף.</summary>
    public static ApproverDto ToApprover(int? approverId, string? approverName)
    {
        return new ApproverDto { Id = approverId ?? 0, FullName = approverName ?? "" };
    }

    /// <summary>D-13: שם הקובץ נגזר מהקטע האחרון של הנתיב ב-SharePoint (FilePaths).</summary>
    public static FileDto ToFile(int? fileId, string? textFile)
    {
        string path = textFile ?? "";

        return new FileDto { Id = fileId ?? 0, FileName = FilePaths.FileNameFromPath(path), TextFile = path };
    }
}

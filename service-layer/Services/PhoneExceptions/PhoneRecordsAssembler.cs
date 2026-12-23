using Aviv_Service.Models;
using Aviv_Service.Models.PhoneExceptions;
using Aviv_Service.Utils;

namespace Aviv_Service.Services.PhoneExceptions;

/// <summary>
/// הרכבת התשובות מסטי התוצאה של הפרוצדורות (A-4, W-8, §8): הצמדת מכשירים, ימים, פנימיות והיתרים קיימים להורים לפי מזהה,
/// והמרת תאריכים ושעות למחרוזות (I-5). החלקים המשותפים לכל רשומה (מכשירים, ימים, פנימיות, מאשר, קובץ) נבנים ב-RecordPartsAssembler (T-12 של 03).
/// הדגלים (IsPermit, IsEnded) וקוד ה-scope עוברים מהפרוצדורה כמו שהם (I-19).
/// המכשירים והימים של כל שורות התנאים – של הגבלה, של היתר ושל הגבלת המקור של היתר – מגיעים באותם שני סטים, לפי ConditionsRowId.
/// </summary>
public static class PhoneRecordsAssembler
{
    // ===========================================
    // היסטוריה
    // ===========================================

    public static TraineePhoneRecordsResponseDto BuildHistory(TraineePhoneRecordsRowSets rows)
    {
        ILookup<int, DeviceRow> devicesByConditionsRowId = rows.Devices.ToLookup(device => device.ConditionsRowId);
        ILookup<int, DayRow> daysByConditionsRowId = rows.Days.ToLookup(day => day.ConditionsRowId);
        ILookup<int, InstituteRow> institutesByRestrictionId = rows.Institutes.ToLookup(institute => institute.RestrictionNumberId);

        var response = new TraineePhoneRecordsResponseDto();

        foreach (PhoneRecordRow row in rows.Records)
        {
            response.Records.Add(ToRecord(row, devicesByConditionsRowId, daysByConditionsRowId, institutesByRestrictionId));
        }

        // B-5: המיון והחיפוש הם של הקליינט
        return response;
    }

    private static TraineePhoneRecordDto ToRecord(
        PhoneRecordRow row,
        ILookup<int, DeviceRow> devicesByConditionsRowId,
        ILookup<int, DayRow> daysByConditionsRowId,
        ILookup<int, InstituteRow> institutesByRestrictionId)
    {
        var record = new TraineePhoneRecordDto
        {
            IsPermit = row.IsPermit,
            Id = row.Id,
            IdntAvivRestrictionNumber = row.RestrictionNumberId,
            IdntTrainee = row.TraineeId,
            IdntAvivListPhoneNumber = row.PhoneNumberId,
            TextPhoneNumber = row.PhoneNumber,
            DateStart = DateTimeStrings.FormatDate(row.DateStart),
            DateEnd = DateTimeStrings.FormatDate(row.DateEnd),
            IsEnded = row.IsEnded,
            NumbDurationLimit = row.NumbDurationLimit,
            // D-2, W-4: הימים והמכשירים יושבים על שורת התנאים (של הגבלה – השורה הצמודה; של היתר – ההיתר עצמו).
            // הגבלה בלי חלון היתר – בלי שורה, בלי ימים ובלי מכשירים
            NumbDayOfWeekList = RecordPartsAssembler.ToDayNumbers(daysByConditionsRowId, row.ConditionsRowId),
            TimePermitStart = DateTimeStrings.FormatTime(row.TimePermitStart),
            TimePermitEnd = DateTimeStrings.FormatTime(row.TimePermitEnd),
            IdntDeviceList = RecordPartsAssembler.ToDeviceIds(devicesByConditionsRowId, row.ConditionsRowId),
            TextReason = row.TextReason ?? "",
            Approver = RecordPartsAssembler.ToApprover(row.IdntUserApproval, row.ApproverName),
            ApprovedFile = RecordPartsAssembler.ToFile(row.IdntApprovedFile, row.TextFile),
            DateCreated = DateTimeStrings.FormatTimestamp(row.DateCreated) ?? "",
            DateUpdated = DateTimeStrings.FormatTimestamp(row.DateUpdated),
            IdntUserUpdate = row.IdntUserUpdate ?? 0,
        };

        if (row.IsPermit)
        {
            record.SourceRestriction = ToSourceSummary(row, institutesByRestrictionId[row.RestrictionNumberId], devicesByConditionsRowId, daysByConditionsRowId);
        }

        return record;
    }

    /// <summary>
    /// תקציר הגבלת המקור של היתר בהיסטוריה, מעמודות Source* של שורת ההיתר. W-9: כולל את התנאים של ההגבלה עצמה –
    /// המשך שלה, וחלון ההיתר שבתוכה לפי SourceConditionsRowId. ההיתרים הקיימים אינם ממולאים כאן (§8).
    /// </summary>
    private static SourceRestrictionSummaryDto ToSourceSummary(
        PhoneRecordRow permitRow,
        IEnumerable<InstituteRow> institutes,
        ILookup<int, DeviceRow> devicesByConditionsRowId,
        ILookup<int, DayRow> daysByConditionsRowId)
    {
        return new SourceRestrictionSummaryDto
        {
            IdntAvivRestrictionNumber = permitRow.RestrictionNumberId,
            IdntAvivTraineeRestrictionNumber = permitRow.SourceTraineeRestrictionNumberId,
            IdntAvivListPhoneNumber = permitRow.PhoneNumberId,
            TextPhoneNumber = permitRow.PhoneNumber,
            CodeRestrictionScope = permitRow.SourceCodeRestrictionScope ?? 0,
            Institutes = RecordPartsAssembler.ToInstitutes(institutes),
            DateStart = DateTimeStrings.FormatDate(permitRow.SourceDateStart),
            DateEnd = DateTimeStrings.FormatDate(permitRow.SourceDateEnd),
            TextReason = permitRow.SourceTextReason ?? "",
            NumbDurationLimit = permitRow.SourceNumbDurationLimit,
            NumbDayOfWeekList = RecordPartsAssembler.ToDayNumbers(daysByConditionsRowId, permitRow.SourceConditionsRowId),
            TimePermitStart = DateTimeStrings.FormatTime(permitRow.SourceTimePermitStart),
            TimePermitEnd = DateTimeStrings.FormatTime(permitRow.SourceTimePermitEnd),
            IdntDeviceList = RecordPartsAssembler.ToDeviceIds(devicesByConditionsRowId, permitRow.SourceConditionsRowId),
        };
    }

    // ===========================================
    // איתור הגבלות להיתר
    // ===========================================

    /// <param name="requestedPhoneNumbers">המספרים המנורמלים של הבקשה; לכל אחד תוצאה, בסדר הזה, גם כשאין לו הגבלות.</param>
    public static LookupRestrictionsForPermitResponseDto BuildLookup(RestrictionsForPermitRowSets rows, string[] requestedPhoneNumbers)
    {
        ILookup<int, InstituteRow> institutesByRestrictionId = rows.Institutes.ToLookup(institute => institute.RestrictionNumberId);
        ILookup<int, ExistingPermitRow> existingPermitsByRestrictionId = rows.ExistingPermits.ToLookup(permit => permit.RestrictionNumberId);
        ILookup<int, DeviceRow> devicesByConditionsRowId = rows.Devices.ToLookup(device => device.ConditionsRowId);
        ILookup<int, DayRow> daysByConditionsRowId = rows.Days.ToLookup(day => day.ConditionsRowId);

        var response = new LookupRestrictionsForPermitResponseDto();

        foreach (string phoneNumber in requestedPhoneNumbers)
        {
            // ספק 04 §2.7: ארצי → פנימייה → חניך, ואז לפי תאריך ההתחלה.
            // קוד 1 (כללית) לפני 2 (חניך); בתוך הכלליות – בלי פנימיות (ארצית) לפני עם פנימיות (D-5)
            List<SourceRestrictionSummaryDto> restrictions = rows.Restrictions
                .Where(restriction => restriction.PhoneNumber == phoneNumber)
                .Select(restriction => ToSourceSummary(restriction, institutesByRestrictionId, existingPermitsByRestrictionId, devicesByConditionsRowId, daysByConditionsRowId))
                .OrderBy(summary => summary.CodeRestrictionScope)
                .ThenBy(summary => summary.Institutes.Count > 0)
                .ThenBy(summary => summary.DateStart)
                .ToList();

            response.Results.Add(new PhoneLookupResultDto { TextPhoneNumber = phoneNumber, ActiveRestrictions = restrictions });
        }

        return response;
    }

    /// <summary>
    /// הגבלה שאפשר לכתוב עליה היתר. W-9: עם התנאים של ההגבלה עצמה – המשך שלה, וחלון ההיתר שבתוכה לפי ConditionsRowId –
    /// ועם ההיתרים שכבר קיימים עליה לחניך.
    /// </summary>
    private static SourceRestrictionSummaryDto ToSourceSummary(
        SourceRestrictionRow row,
        ILookup<int, InstituteRow> institutesByRestrictionId,
        ILookup<int, ExistingPermitRow> existingPermitsByRestrictionId,
        ILookup<int, DeviceRow> devicesByConditionsRowId,
        ILookup<int, DayRow> daysByConditionsRowId)
    {
        List<ExistingPermitDto> existingPermits = existingPermitsByRestrictionId[row.RestrictionNumberId]
            .Select(permit => ToExistingPermit(permit, devicesByConditionsRowId, daysByConditionsRowId))
            .ToList();

        return new SourceRestrictionSummaryDto
        {
            IdntAvivRestrictionNumber = row.RestrictionNumberId,
            IdntAvivTraineeRestrictionNumber = row.TraineeRestrictionNumberId,
            IdntAvivListPhoneNumber = row.PhoneNumberId,
            TextPhoneNumber = row.PhoneNumber,
            CodeRestrictionScope = row.CodeRestrictionScope,
            Institutes = RecordPartsAssembler.ToInstitutes(institutesByRestrictionId[row.RestrictionNumberId]),
            DateStart = DateTimeStrings.FormatDate(row.DateStart),
            DateEnd = DateTimeStrings.FormatDate(row.DateEnd),
            TextReason = row.TextReason ?? "",
            NumbDurationLimit = row.NumbDurationLimit,
            NumbDayOfWeekList = RecordPartsAssembler.ToDayNumbers(daysByConditionsRowId, row.ConditionsRowId),
            TimePermitStart = DateTimeStrings.FormatTime(row.TimePermitStart),
            TimePermitEnd = DateTimeStrings.FormatTime(row.TimePermitEnd),
            IdntDeviceList = RecordPartsAssembler.ToDeviceIds(devicesByConditionsRowId, row.ConditionsRowId),
            ExistingTraineePermits = existingPermits,
        };
    }

    /// <summary>היתר קיים: שורת התנאים שלו היא ההיתר עצמו, ולכן הימים והמכשירים שלו מפתחים לפי PermitId.</summary>
    private static ExistingPermitDto ToExistingPermit(
        ExistingPermitRow row,
        ILookup<int, DeviceRow> devicesByConditionsRowId,
        ILookup<int, DayRow> daysByConditionsRowId)
    {
        return new ExistingPermitDto
        {
            Id = row.PermitId,
            DateStart = DateTimeStrings.FormatDate(row.DateStart),
            DateEnd = DateTimeStrings.FormatDate(row.DateEnd),
            NumbDurationLimit = row.NumbDurationLimit,
            NumbDayOfWeekList = RecordPartsAssembler.ToDayNumbers(daysByConditionsRowId, row.PermitId),
            TimePermitStart = DateTimeStrings.FormatTime(row.TimePermitStart),
            TimePermitEnd = DateTimeStrings.FormatTime(row.TimePermitEnd),
            IdntDeviceList = RecordPartsAssembler.ToDeviceIds(devicesByConditionsRowId, row.PermitId),
        };
    }
}

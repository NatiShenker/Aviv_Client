using Aviv_Service.Models;
using Aviv_Service.Models.TraineeRestrictions;
using Aviv_Service.Utils;

namespace Aviv_Service.Services.TraineeRestrictions;

/// <summary>
/// הרכבת תשובת ההיסטוריה משלושת סטי התוצאה של SP_AVIV_GET_TRAINEE_RESTRICTIONS (A-4, W-8, 02-architecture.md §8):
/// הצמדת המכשירים והימים לשורת ההיתר הצמודה שלהם לפי ConditionsRowId, והמרת תאריכים ושעות למחרוזות (I-5).
/// החלקים המשותפים לכל רשומה (מכשירים, ימים, מאשר, קובץ) נבנים ב-RecordPartsAssembler (T-12). הדגל IsEnded עובר מהפרוצדורה כמו שהוא (I-19).
/// </summary>
public static class TraineeRestrictionsAssembler
{
    public static TraineeRestrictionsResponseDto BuildHistory(TraineeRestrictionsRowSets rows)
    {
        ILookup<int, DeviceRow> devicesByConditionsRowId = rows.Devices.ToLookup(device => device.ConditionsRowId);
        ILookup<int, DayRow> daysByConditionsRowId = rows.Days.ToLookup(day => day.ConditionsRowId);

        var response = new TraineeRestrictionsResponseDto();

        foreach (TraineeRestrictionRow row in rows.Restrictions)
        {
            response.Records.Add(ToRecord(row, devicesByConditionsRowId, daysByConditionsRowId));
        }

        // B-5: המיון והחיפוש הם של הקליינט
        return response;
    }

    private static TraineeRestrictionRecordDto ToRecord(
        TraineeRestrictionRow row,
        ILookup<int, DeviceRow> devicesByConditionsRowId,
        ILookup<int, DayRow> daysByConditionsRowId)
    {
        return new TraineeRestrictionRecordDto
        {
            Id = row.Id,
            IdntTrainee = row.TraineeId,
            DateStart = DateTimeStrings.FormatDate(row.DateStart),
            DateEnd = DateTimeStrings.FormatDate(row.DateEnd),
            IsEnded = row.IsEnded,
            NumbDurationLimit = row.NumbDurationLimit,
            // D-2, W-4: חלון ההיתר יושב על שורת ההיתר הצמודה; הגבלה בלי חלון – בלי שורה, בלי ימים ובלי מכשירים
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
    }
}

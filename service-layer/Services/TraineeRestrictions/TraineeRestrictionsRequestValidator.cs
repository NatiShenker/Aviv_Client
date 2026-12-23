using Aviv_Service.Models.TraineeRestrictions;
using Aviv_Service.Utils;

namespace Aviv_Service.Services.TraineeRestrictions;

/// <summary>
/// האימות המבני של כל בקשה של "הגבלות לחניך", לפני כל פנייה ל-DB (02-architecture.md §6, A-12), מורכב מכללי RequestRules
/// עם שמות השדות של TraineeRestrictionsRequestFields (T-12, I-21). הכלל הראשון שנכשל בשדה הופך ל-ApiException(400, שם השדה).
/// I-4: כל שיטה מחזירה עותק מנורמל של הבקשה (record עם with) – מזהים וימים ללא כפילויות – והעותק הזה הוא שממשיך ל-repository.
/// </summary>
public static class TraineeRestrictionsRequestValidator
{
    public static GetTraineeRestrictionsRequestDto ValidateGetRestrictions(GetTraineeRestrictionsRequestDto request)
    {
        int[] traineeIds = RequestRules.RequireIdList(request.IdntTraineeList, TraineeRestrictionsRequestFields.IdntTraineeList);

        return request with { IdntTraineeList = traineeIds };
    }

    public static CreateTraineeRestrictionRequestDto ValidateCreate(CreateTraineeRestrictionRequestDto request)
    {
        int[] traineeIds = RequestRules.RequireIdList(request.IdntTraineeList, TraineeRestrictionsRequestFields.IdntTraineeList);
        RequestRules.RequireDateRange(request.DateRestrictionStart, request.DateRestrictionEnd, TraineeRestrictionsRequestFields.DateRestrictionStart, TraineeRestrictionsRequestFields.DateRestrictionEnd);
        (int[] dayNumbers, int[] deviceIds) = ValidateConditions(request.NumbDurationLimit, request.NumbDayOfWeekList, request.TimePermitStart, request.TimePermitEnd, request.IdntDeviceList);
        ValidateApproval(request.TextRestrictionReason, request.CodeRestrictionReason, request.IdntUserApproval, request.TextFile);

        return request with { IdntTraineeList = traineeIds, NumbDayOfWeekList = dayNumbers, IdntDeviceList = deviceIds };
    }

    public static UpdateTraineeRestrictionRequestDto ValidateUpdate(UpdateTraineeRestrictionRequestDto request)
    {
        RequestRules.RequirePositive(request.IdntPrevious, TraineeRestrictionsRequestFields.IdntPrevious);
        RequestRules.RequireDateRange(request.DateRestrictionStart, request.DateRestrictionEnd, TraineeRestrictionsRequestFields.DateRestrictionStart, TraineeRestrictionsRequestFields.DateRestrictionEnd);
        (int[] dayNumbers, int[] deviceIds) = ValidateConditions(request.NumbDurationLimit, request.NumbDayOfWeekList, request.TimePermitStart, request.TimePermitEnd, request.IdntDeviceList);
        ValidateApproval(request.TextRestrictionReason, request.CodeRestrictionReason, request.IdntUserApproval, request.TextFile);

        return request with { NumbDayOfWeekList = dayNumbers, IdntDeviceList = deviceIds };
    }

    // ===========================================
    // תנאי ההגבלה, והאישור
    // ===========================================

    /// <summary>
    /// משך ריק או 1–120; ימים בין 1 ל-7 ללא כפילויות (ריק = כל הימים, W-7); שעות שתיהן או אף אחת (W-11: הקליינט שולח אותן ריקות);
    /// מכשירים חיוביים ללא כפילויות (ריק = כל המכשירים). מוחזרות שתי הרשימות המנורמלות (I-4).
    /// </summary>
    private static (int[] DayNumbers, int[] DeviceIds) ValidateConditions(int? durationMinutes, int[]? dayNumbers, string? timePermitStart, string? timePermitEnd, int[]? deviceIds)
    {
        RequestRules.RequireDurationRange(durationMinutes, TraineeRestrictionsRequestFields.NumbDurationLimit);
        int[] distinctDayNumbers = RequestRules.DistinctDaysOfWeek(dayNumbers, TraineeRestrictionsRequestFields.NumbDayOfWeekList);
        RequestRules.ValidateTimeWindow(timePermitStart, timePermitEnd, TraineeRestrictionsRequestFields.TimePermitStart, TraineeRestrictionsRequestFields.TimePermitEnd);
        int[] distinctDeviceIds = RequestRules.DistinctPositiveIds(deviceIds, TraineeRestrictionsRequestFields.IdntDeviceList);

        return (distinctDayNumbers, distinctDeviceIds);
    }

    /// <summary>פירוט חובה עד אורך העמודה (T-3, I-14), קוד סיבה חובה (I-23), מאשר, ונתיב קובץ חובה (D-13).</summary>
    private static void ValidateApproval(string? details, int codeReason, int approverId, string? textFile)
    {
        RequestRules.RequireText(details, TraineeRestrictionsLimits.DetailsMaxLength, TraineeRestrictionsRequestFields.TextRestrictionReason);
        RequestRules.RequirePositive(codeReason, TraineeRestrictionsRequestFields.CodeRestrictionReason);
        RequestRules.RequirePositive(approverId, TraineeRestrictionsRequestFields.IdntUserApproval);
        RequestRules.RequireText(textFile, FilePaths.TextFileMaxLength, TraineeRestrictionsRequestFields.TextFile);
    }
}

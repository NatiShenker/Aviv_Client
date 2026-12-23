namespace Aviv_Service.Models.PhoneExceptions;

// השורות השטוחות שהפרוצדורות של "הגבלות והיתרים למספר" מחזירות. הכינויים ב-SQL הם שמות המאפיינים (Dapper ממפה לפי שם).
// תאריכים כ-DateTime; המחרוזות נוצרות ב-PhoneRecordsAssembler (I-5). DeviceRow, DayRow, InstituteRow ו-CreatedIdRow יושבים ב-Models/RecordRows.cs (T-12 של 03).

/// <summary>
/// תוצאות 1 ו-2 של SP_AVIV_GET_TRAINEE_NUMBER_RESTRICTIONS_AND_PERMITS: הגבלה (IsPermit = 0) או היתר (IsPermit = 1), אותם כינויים בשתיהן.
/// העמודות של היתר בלבד (Source*) חסרות בתוצאת ההגבלות, ולכן הן nullable ונשארות ריקות שם.
/// </summary>
public class PhoneRecordRow
{
    public int Id { get; set; }
    public bool IsPermit { get; set; }
    public bool IsEnded { get; set; }

    /// <summary>הגבלת המספר (AVIV_RESTRICTION_NUMBER): ההורה של הגבלה, או הגבלת המקור של היתר.</summary>
    public int RestrictionNumberId { get; set; }

    /// <summary>השורה שאליה שייכים המכשירים והימים (D-2): שורת ההיתר הצמודה של הגבלה (null כשאין חלון היתר, W-4), או ההיתר עצמו.</summary>
    public int? ConditionsRowId { get; set; }

    public int TraineeId { get; set; }
    public int PhoneNumberId { get; set; }
    public string PhoneNumber { get; set; } = "";
    public DateTime DateStart { get; set; }
    public DateTime DateEnd { get; set; }

    /// <summary>של הגבלה – משורת האב (W-3); של היתר – משורת ההיתר. null = מלא.</summary>
    public int? NumbDurationLimit { get; set; }

    public DateTime? TimePermitStart { get; set; }
    public DateTime? TimePermitEnd { get; set; }
    public string? TextReason { get; set; }
    public int? IdntUserApproval { get; set; }

    /// <summary>I-22: שם הגורם המאשר מ-A_WORKERS; ריק כשאין שורת ייחוס (C-8).</summary>
    public string? ApproverName { get; set; }

    public int? IdntApprovedFile { get; set; }
    public string? TextFile { get; set; }

    // I-18: עמודות הביקורת nullable – שורות שנכתבו לפני הפיצ'ר עשויות להיות בלי ערך, ו-Dapper נופל על NULL למאפיין לא-nullable
    public DateTime? DateCreated { get; set; }
    public DateTime? DateUpdated { get; set; }
    public int? IdntUserUpdate { get; set; }

    // היתר בלבד: תקציר הגבלת המקור
    public int? SourceCodeRestrictionScope { get; set; }
    public DateTime? SourceDateStart { get; set; }
    public DateTime? SourceDateEnd { get; set; }
    public string? SourceTextReason { get; set; }
    public int? SourceTraineeRestrictionNumberId { get; set; }

    // היתר בלבד, W-9: התנאים של הגבלת המקור עצמה – המשך שלה, והשעות של חלון ההיתר שבתוכה.
    // SourceConditionsRowId – שורת ההיתר הצמודה שלה, שאליה שייכים המכשירים והימים של החלון; null כשאין חלון
    public int? SourceNumbDurationLimit { get; set; }
    public DateTime? SourceTimePermitStart { get; set; }
    public DateTime? SourceTimePermitEnd { get; set; }
    public int? SourceConditionsRowId { get; set; }
}

/// <summary>תוצאה 1 של SP_AVIV_GET_RESTRICTIONS_FOR_PERMIT: הגבלה שחלה על החניך עבור מספר מהבקשה (A-5).</summary>
public class SourceRestrictionRow
{
    public string PhoneNumber { get; set; } = "";
    public int RestrictionNumberId { get; set; }

    /// <summary>שורת החניך, רק להגבלת חניך.</summary>
    public int? TraineeRestrictionNumberId { get; set; }

    public int PhoneNumberId { get; set; }

    /// <summary>CODE_RESTRICTION_SCOPE: 1 כללית, 2 חניך (D-5).</summary>
    public int CodeRestrictionScope { get; set; }

    public DateTime DateStart { get; set; }
    public DateTime DateEnd { get; set; }
    public string? TextReason { get; set; }

    // W-9: התנאים של ההגבלה עצמה – המשך שלה (משורת האב, W-3), והשעות של חלון ההיתר שבתוכה.
    // ConditionsRowId – שורת ההיתר הצמודה של החניך עליה, שאליה שייכים המכשירים והימים של החלון; null כשאין חלון
    public int? NumbDurationLimit { get; set; }
    public DateTime? TimePermitStart { get; set; }
    public DateTime? TimePermitEnd { get; set; }
    public int? ConditionsRowId { get; set; }
}

/// <summary>תוצאה 3 של SP_AVIV_GET_RESTRICTIONS_FOR_PERMIT: היתר קיים של החניך על הגבלת מקור, שלא הסתיים.</summary>
public class ExistingPermitRow
{
    public int PermitId { get; set; }
    public int RestrictionNumberId { get; set; }
    public DateTime DateStart { get; set; }
    public DateTime DateEnd { get; set; }
    public int? NumbDurationLimit { get; set; }
    public DateTime? TimePermitStart { get; set; }
    public DateTime? TimePermitEnd { get; set; }
}

/// <summary>
/// סטי התוצאה של SP_AVIV_GET_TRAINEE_NUMBER_RESTRICTIONS_AND_PERMITS: הרשומות (הגבלות והיתרים יחד), המכשירים, הימים, הפנימיות.
/// המכשירים והימים הם של כל שורות התנאים: של ההגבלות, של ההיתרים ושל הגבלות המקור של ההיתרים (W-9).
/// </summary>
public record TraineePhoneRecordsRowSets(
    List<PhoneRecordRow> Records,
    List<DeviceRow> Devices,
    List<DayRow> Days,
    List<InstituteRow> Institutes);

/// <summary>
/// חמשת סטי התוצאה של SP_AVIV_GET_RESTRICTIONS_FOR_PERMIT, בסדר שבו הפרוצדורה מחזירה אותם.
/// המכשירים והימים הם של חלונות ההיתר של ההגבלות ושל ההיתרים הקיימים (W-9).
/// </summary>
public record RestrictionsForPermitRowSets(
    List<SourceRestrictionRow> Restrictions,
    List<InstituteRow> Institutes,
    List<ExistingPermitRow> ExistingPermits,
    List<DeviceRow> Devices,
    List<DayRow> Days);

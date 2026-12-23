/**
 * @file common.schema.ts
 * @description טיפוסים משותפים, פרימיטיביים ומבני בסיס עבור קליינט "מבט" ו"חוסאם".
 * שמות השדות הם של Aviv_Service: ה-camelCase של ה-DTO בסגנון ה-DB (A-7), כפי שהסרביס מחזיר ומקבל.
 */

/** פורמט תאריך: YYYY-MM-DD */
export type ISODateString = string;

/** פורמט שעה יומית: HH:mm (למשל "16:00") */
export type TimeString = string;

/** מספר טלפון מנורמל (ספרות בלבד, 9-10 ספרות, למשל "0501234567") */
export type PhoneString = string;

/** פריט גנרי של מזהה ושם לתצוגה (עבור JOIN מטבלאות פענוח בשרת) */
export interface LookupItem<TId = number> {
  id: TId;
  name: string;
}

/**
 * הגורם המאשר (IDNT_USER_APPROVAL): נבחר ב-Client מול MFE חיצוני; בשליפה השם מצורף בשרת מטבלת העובדים,
 * וריק כשאין שורה (C-8). התפקיד לא מצורף כרגע
 */
export interface ApproverRef {
  id: number;
  fullName: string;
  roleTitle?: string | null;
}

/** קובץ האישור (AVIV_FILE): textFile הוא הנתיב ב-SharePoint, ו-fileName נגזר ממנו בשרת (D-13) */
export interface ApprovedFileDto {
  id: number;
  fileName: string;
  textFile: string;
}

/** הקובץ שהועלה ל-SharePoint, כפי שהוא נשלח בשמירה (textFile + textFileName) ומוחזק בטופס */
export type ApprovedFileInput = Pick<ApprovedFileDto, "fileName" | "textFile">;

/**
 * אופי ההגבלה / ההיתר:
 * - "full": חסימה הרמטית (בהגבלה) או פתיחה מלאה ללא הגבלת דקות (בהיתר)
 * - "limited": שיחה מוגבלת למשך דקות מרבי (NUMB_DURATION_LIMIT)
 */
export type CallLimitKind = "full" | "limited";

/**
 * תנאי השיחה של רשומה (משותף להגבלת חניך, להגבלת מספר ולהיתר למספר): המשך המרבי, וחלון ההיתר.
 *
 * חלון ההיתר הוא חלון אחד, שמוגדר בשלושה שדות: ימים, שעות ומכשירים. השדות חלים יחד (AND), וכמה ערכים באותו שדה
 * הם "אחד מהם". שדה ריק אינו מצמצם את החלון, וכשכל השדות ריקים אין חלון.
 * - בהגבלה: החלון שבו ההגבלה לא חלה. בהגבלה מלאה מותר להתקשר בתוכו, ומחוצה לו השיחות חסומות.
 *   בהגבלת משך אין בתוכו הגבלת משך, ומחוצה לו השיחות מוגבלות במשך - ולא חסומות.
 * - בהיתר למספר: התנאים שבהם ההיתר חל. בלי תנאים ההיתר חל תמיד.
 * בהגבלת חניך אין שעות (הטופס שולח תמיד null); בהגבלה ובהיתר למספר יש את שלושת השדות.
 *
 * בשליפה (GET) מוחזרים מזהי המכשירים בלבד, כמו בשליחה (E-8); השם נלקח מרשימת מכשירי הפנימייה שכבר נטענה
 * (features/records/deviceNames), ומכשיר שאינו בה - הוסר - מוצג בטקסט נפילה.
 */
export interface PermittedCallConditionsDto {
  /** משך שיחה מרבי בדקות (1-120). null = בלי משך: הגבלה מלאה, או היתר מלא */
  numbDurationLimit: number | null;
  /** שעת ההתחלה של חלון ההיתר, בכל אחד מימי החלון (TIME_PERMIT_START). null = השעות אינן מצמצמות את החלון */
  timePermitStart: TimeString | null;
  /** שעת הסיום של חלון ההיתר (TIME_PERMIT_END). null = השעות אינן מצמצמות את החלון */
  timePermitEnd: TimeString | null;
  /**
   * ימי השבוע של חלון ההיתר, כפי שהם נשמרים ב-AVIV_PERMITS_DAY.NUMB_DAY_OF_WEEK: 1 = ראשון עד 7 = שבת.
   * מערך ריק [] = הימים אינם מצמצמים את החלון
   */
  numbDayOfWeekList: number[];
  /** מזהי המכשירים של חלון ההיתר (AVIV_PERMITS_DEVICE.IDNT_DEVICE). מערך ריק [] = המכשירים אינם מצמצמים את החלון */
  idntDeviceList: number[];
}

/**
 * תנאי השיחה בעת שליחה לשרת (POST / PUT), באותה משמעות של PermittedCallConditionsDto. בלי חלון נשלחים
 * null בשעות ומערכים ריקים בימים ובמכשירים
 */
export interface PermittedCallConditionsInput {
  numbDurationLimit: number | null;
  timePermitStart: TimeString | null;
  timePermitEnd: TimeString | null;
  /** ימי השבוע של חלון ההיתר (NUMB_DAY_OF_WEEK): 1 = ראשון עד 7 = שבת, בלי כפילויות. מערך ריק [] = כל הימים */
  numbDayOfWeekList: number[];
  /** מזהי המכשירים של חלון ההיתר (IDNT_DEVICE). מערך ריק [] = כל המכשירים */
  idntDeviceList: number[];
}

/**
 * פרטי ההחלטה והאישור בשליפה מהשרת (GET).
 * הסיבה מהרשימה הסגורה אינה מוחזרת: היא עדיין לא נשמרת ב-DB (I-23, pending-decisions)
 */
export interface DecisionApprovalDto {
  /** הפירוט בטקסט חופשי (TEXT_RESTRICTION_REASON / TEXT_PERMIT_REASON) */
  textReason: string;
  /** הגורם המאשר (IDNT_USER_APPROVAL + שם מתוך JOIN) */
  approver: ApproverRef;
  /** קובץ האישור שצורף (IDNT_APPROVED_FILE → AVIV_FILE) */
  approvedFile: ApprovedFileDto;
}

/**
 * האישור בשליחה לשרת (POST / PUT): הגורם המאשר והקובץ.
 * הפירוט וקוד הסיבה הם שדות של כל בקשה בשמה (textRestrictionReason + codeRestrictionReason / textPermitReason + codePermitReason)
 */
export interface ApprovalInput {
  /** מזהה הגורם המאשר שהתקבל מה-MFE השלישי (IDNT_USER_APPROVAL) */
  idntUserApproval: number;
  /** הנתיב של הקובץ ב-SharePoint; הפרוצדורה מכניסה ממנו את שורת AVIV_FILE (D-13) */
  textFile: string;
  /** שם הקובץ לתצוגה בלבד; הפרוצדורה מקבלת את הנתיב בלבד */
  textFileName: string;
}

/**
 * שדות מעקב ובקרה (Audit) שחוזרים בכל רשומה מהשרת
 */
export interface AuditMetadataDto {
  /** הסתיימה לפי שעון השרת, ברמת יום (I-19). רשומה עתידית אינה "הסתיימה" (OQ-01) */
  isEnded: boolean;
  /** yyyy-MM-ddTHH:mm:ss בזמן השרת, בלי אזור זמן (I-18) */
  dateCreated: string;
  dateUpdated: string | null;
  idntUserUpdate: number;
}

/**
 * מעטפת תשובה אחידה לפעולות שמירה/עדכון (POST / PUT)
 * מאחר שכל עדכון יוצר רשומה חדשה ב-DB, השרת תמיד מחזיר את המזהה/ים החדשים שנוצרו - ורק אותם (A-14, I-20).
 */
export interface MutationResultDto {
  createdIds: number[];
}

/** כיוון מיון ברשימות בצד הלקוח (רשימת החניכים וההיסטוריות) */
export type SortDirection = "asc" | "desc";

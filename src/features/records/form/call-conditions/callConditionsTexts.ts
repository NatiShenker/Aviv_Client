import { WEEK_DAY } from "./weekDays";

// רווח קשיח, כדי ש"עד X דק׳" לא יישבר בין שורות (ספק 00 §5)
const NO_BREAK_SPACE = " ";

// גרש עברי (׳), כמו ביחידה שבשדה המשך
const durationMinutes = (minutes: number) => `${minutes}${NO_BREAK_SPACE}דק׳`;
const durationUpTo = (minutes: number) => `עד${NO_BREAK_SPACE}${durationMinutes(minutes)}`;

/** טקסטים משותפים לתנאי השיחה בהגבלות ובהיתרים: ערכי תצוגה והודעות ולידציה (ספק 00 §5, ספק 03-04 §5) */
export const CALL_CONDITIONS_TEXTS = {
  values: {
    allDays: "כל הימים",
    allDay: "כל היום",
    allDevices: "כל המכשירים",
    notSet: "לא הוגדרו",
    // חלון ההיתר כשורה אחת, בהגבלה שלא הוגדר בה היתר. מוצע - ממתין לאישור (pending-decisions)
    noPermitWindow: "לא הוגדר",
    /** בין חלקי חלון ההיתר בשורה אחת, למשל "שישי · טלפון משרד" */
    windowPartsSeparator: " · ",
    /** בין הימים שנבחרו, למשל "ראשון, שלישי". מוצע - ממתין לאישור (pending-decisions) */
    daysSeparator: ", ",
    devicesCount: (count: number) => `${count} מכשירים`,
    durationUpTo,
    // E-8: שם מכשיר ברשומה כשרשימת המכשירים עוד לא נטענה - תחילת הפורמט של השרת ("מכשיר {מזהה}, {מיקום}") בלי המיקום
    deviceById: (deviceId: number) => `מכשיר ${deviceId}`,
    // מוצע - ממתין לאישור (pending-decisions): מכשיר שאינו ברשימת מכשירי הפנימייה, כלומר הוסר (LOGI_ACTIVE = 0)
    inactiveDevice: (deviceId: number) => `מכשיר ${deviceId} - לא פעיל`,
  },

  // שמות ימי השבוע, בבחירת הימים ובתקציר שלהם
  weekDayNames: {
    [WEEK_DAY.sunday]: "ראשון",
    [WEEK_DAY.monday]: "שני",
    [WEEK_DAY.tuesday]: "שלישי",
    [WEEK_DAY.wednesday]: "רביעי",
    [WEEK_DAY.thursday]: "חמישי",
    [WEEK_DAY.friday]: "שישי",
    [WEEK_DAY.saturday]: "שבת",
  },

  // תווית הסוג בכרטיס (ספק 03 overview §3.1, ספק 04 overview §3)
  typeLabels: {
    restriction: {
      full: "הגבלה מלאה",
      limited: (minutes: number) => `הגבלת משך שיחה - ${durationUpTo(minutes)}`,
    },
    permit: {
      full: "היתר מלא",
      limited: (minutes: number) => `היתר עם הגבלת משך - ${durationUpTo(minutes)}`,
    },
  },

  validation: {
    datesRequired: "יש לבחור תאריך התחלה ותאריך סיום",
    endBeforeStart: "תאריך הסיום לא יכול להיות לפני תאריך ההתחלה",
    duration: (minMinutes: number, maxMinutes: number) => `יש להזין מספר דקות שלם בין ${minMinutes} ל-${maxMinutes}`,
    hoursRequired: "יש לבחור שעת התחלה ושעת סיום",
    endTimeBeforeStart: "שעת הסיום חייבת להיות אחרי שעת ההתחלה",
  },

  // היתר למספר על הגבלת משך: המשך שלו ארוך ממשך ההגבלה. ההסבר שליד שדה המשך, והשגיאה בשמירה - באותה שיטה של
  // תאריכי ההיתר (ספק 04 form §3.4, §5). מוצעים - ממתינים לאישור (pending-decisions)
  durationAboveRestriction: {
    hint: (restrictionMinutes: number) => `ארוך ממשך ההגבלה: ${durationMinutes(restrictionMinutes)}`,
    error: (restrictionMinutes: number) =>
      `משך ההיתר צריך להיות ארוך ממשך ההגבלה: ${durationMinutes(restrictionMinutes)}`,
  },
} as const;

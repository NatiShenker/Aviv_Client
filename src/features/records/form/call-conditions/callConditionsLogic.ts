import type {
  CallLimitKind,
  ISODateString,
  PermittedCallConditionsDto,
  PermittedCallConditionsInput,
  TimeString,
} from "@/types/common.schema";
import type { DeviceDto } from "@/types/organization.schema";
import { formatTimeRange } from "@/utils/dates";
import { isolateLtr } from "@/utils/text";
import type { DeviceNameResolver } from "../../deviceNames";
import { createDefaultDateRange } from "../dateRangeLogic";
import { FORM_TEXTS } from "../formTexts";
import { CALL_CONDITIONS_TEXTS } from "./callConditionsTexts";
import { WEEK_DAYS_IN_ORDER } from "./weekDays";

/*
 * תנאי השיחה המשותפים להגבלות ולהיתרים: תאריכים, סוג (מלא / הגבלת משך), וחלון ההיתר - ימים, שעות ומכשירים.
 * משמש את טופס החניך (ספק 03) ואת טופס המספר (ספק 04), ואת כרטיסי ההיסטוריה שלהם.
 */

const TEXTS = CALL_CONDITIONS_TEXTS;

/**
 * "restriction" - הגבלה: השדות מגדירים את החלון שבו ההגבלה לא חלה. שדה שלא הוגדר מוצג לפי הכלל
 * "פתוחה כברירת מחדל" (ספק 03 overview §3.2).
 * "permit" - היתר למספר: השדות הם התנאים שבהם ההיתר חל, ושדה שלא הוגדר הוא תמיד "כל..." (ספק 04 overview §3).
 */
export type CallRuleKind = "restriction" | "permit";

// ── ערכי הטופס ──

/** ערכי התנאים בטופס. שדה ריק = מחרוזת ריקה (כמו בפקדים הנייטיביים) */
export interface CallConditionsValues {
  startDate: ISODateString;
  endDate: ISODateString;
  limitKind: CallLimitKind;
  /** מה שהוקלד בשדה המשך. נשמר גם בסוג המלא, אבל לא נשלח (ספק 00 §3.9) */
  durationText: string;
  /** ימי השבוע שנבחרו, במספור של weekDays (1 = ראשון עד 7 = שבת) */
  weekDays: number[];
  startTime: TimeString;
  endTime: TimeString;
  deviceIds: number[];
}

/** שדה בחלון ההיתר - שורה בבלוק שבטופס */
export type PermittedCondition = "days" | "hours" | "devices";

/** השדות של חלון ההיתר, לפי סדר השורות בטופס */
export type PermitWindowFields = readonly PermittedCondition[];

/**
 * השדות של חלון ההיתר בכל פעולה. הם קבועים לפעולה, ואינם משתנים בין סוגי ההגבלה:
 * בהגבלות לחניך אין שעות (ספק 03), ובהגבלות ובהיתרים למספר יש את שלושתם (ספק 04)
 */
export const PERMIT_WINDOW_FIELDS = {
  traineeRestriction: ["days", "devices"],
  numberRecord: ["days", "hours", "devices"],
} as const satisfies Record<string, PermitWindowFields>;

/** אילו אקורדיונים של התנאים פתוחים */
export type OpenConditions = Record<PermittedCondition, boolean>;

/** תנאי השיחה בלי התאריכים: הסוג, המשך, הימים, השעות והמכשירים */
export type CallTermsValues = Omit<CallConditionsValues, "startDate" | "endDate">;

/** רשומה שמורה: תנאי השיחה והתאריכים, בשמות השרת */
export type DatedCallConditions = PermittedCallConditionsDto & { dateStart: ISODateString; dateEnd: ISODateString };

/** סוג מלא, בלי משך ובלי חלון היתר */
export const EMPTY_CALL_TERMS: CallTermsValues = {
  limitKind: "full",
  durationText: "",
  weekDays: [],
  startTime: "",
  endTime: "",
  deviceIds: [],
};

/** רשומה חדשה: היום עד מחר, סוג מלא, בלי חלון היתר (ספק 00 §4.2) */
export function createNewConditionsValues(today: ISODateString): CallConditionsValues {
  return { ...createDefaultDateRange(today), ...EMPTY_CALL_TERMS };
}

export function callTermsFromRecord(record: PermittedCallConditionsDto): CallTermsValues {
  return {
    limitKind: record.numbDurationLimit === null ? "full" : "limited",
    durationText: record.numbDurationLimit === null ? "" : String(record.numbDurationLimit),
    weekDays: [...record.numbDayOfWeekList],
    startTime: record.timePermitStart ?? "",
    endTime: record.timePermitEnd ?? "",
    deviceIds: [...record.idntDeviceList],
  };
}

export function conditionsValuesFromRecord(record: DatedCallConditions): CallConditionsValues {
  return { startDate: record.dateStart, endDate: record.dateEnd, ...callTermsFromRecord(record) };
}

export const CLOSED_CONDITIONS: OpenConditions = { days: false, hours: false, devices: false };

/** אקורדיון שיש בו ערכים פתוח (למשל אחרי שתנאים הועתקו מרשומה) */
export function openConditionsForTerms(terms: CallTermsValues): OpenConditions {
  return {
    days: terms.weekDays.length > 0,
    hours: Boolean(terms.startTime || terms.endTime),
    devices: terms.deviceIds.length > 0,
  };
}

/** אקורדיון שיש בו ערכים נפתח כשרשומה נפתחת לעריכה (ספק 00 §3.10) */
export function openConditionsForRecord(record: PermittedCallConditionsDto | null): OpenConditions {
  return record ? openConditionsForTerms(callTermsFromRecord(record)) : CLOSED_CONDITIONS;
}

// ── ולידציה (ספק 03 form §5, ספק 04 form §5). התאריכים - ב-dateRangeLogic ──

const MIN_DURATION_MINUTES = 1;
const MAX_DURATION_MINUTES = 120;
const DIGITS_ONLY = /^\d+$/;

type DurationValues = Pick<CallConditionsValues, "limitKind" | "durationText">;
type HoursValues = Pick<CallConditionsValues, "startTime" | "endTime">;

/**
 * durationFloorMinutes - בהיתר למספר על הגבלת משך: המשך של ההיתר חייב להיות ארוך ממשך ההגבלה (ספק 04 form §5).
 * null = אין רצפה: הגבלה, או היתר על הגבלה מלאה
 */
export function validateDuration(
  { limitKind, durationText }: DurationValues,
  durationFloorMinutes: number | null = null,
): string | undefined {
  if (limitKind !== "limited") return undefined;
  const minutes = Number(durationText);
  const isInRange = DIGITS_ONLY.test(durationText) && minutes >= MIN_DURATION_MINUTES && minutes <= MAX_DURATION_MINUTES;
  if (!isInRange) {
    return TEXTS.validation.duration(MIN_DURATION_MINUTES, MAX_DURATION_MINUTES);
  }
  if (durationFloorMinutes !== null && minutes <= durationFloorMinutes) {
    return TEXTS.durationAboveRestriction.error(durationFloorMinutes);
  }
  return undefined;
}

export function validateHours({ startTime, endTime }: HoursValues): string | undefined {
  if (Boolean(startTime) !== Boolean(endTime)) return TEXTS.validation.hoursRequired;
  // שעות HH:mm מסודרות נכון גם בהשוואת מחרוזות
  if (startTime && endTime <= startTime) return TEXTS.validation.endTimeBeforeStart;
  return undefined;
}

// ── בניית הבקשה ──

export function toConditionsInput(values: CallConditionsValues): PermittedCallConditionsInput {
  return {
    // הסוג המלא נשמר תמיד בלי משך, גם אם הוקלד ערך
    numbDurationLimit: values.limitKind === "limited" ? Number(values.durationText) : null,
    numbDayOfWeekList: values.weekDays,
    timePermitStart: values.startTime || null,
    timePermitEnd: values.endTime || null,
    idntDeviceList: values.deviceIds,
  };
}

// ── "פתוחה כברירת מחדל" ──

/** מה מוגדר בחלון ההיתר, בלי קשר לאם זו רשומה שמורה או טופס פתוח */
export interface PermittedConditionsState {
  permittedDayCount: number;
  hasPermittedHours: boolean;
  permittedDeviceCount: number;
}

/**
 * הגבלה "פתוחה כברירת מחדל" (ספק 03 overview §3.2): הוגדר בה חלון היתר - ימים, שעות או מכשירים. אז שדה שלא
 * הוגדר אינו מצמצם את החלון, והוא מוצג "כל הימים" / "כל היום" / "כל המכשירים". בלי חלון - "לא הוגדרו".
 * הכלל זהה בשני סוגי ההגבלה: גם בהגבלת משך החלון הוא מה שהוגדר בו, ולא כל היום
 */
export function isRestrictionOpenByDefault(permits: PermittedConditionsState): boolean {
  return permits.permittedDayCount > 0 || permits.hasPermittedHours || permits.permittedDeviceCount > 0;
}

function isOpenByDefault(ruleKind: CallRuleKind, permits: PermittedConditionsState): boolean {
  return ruleKind === "permit" || isRestrictionOpenByDefault(permits);
}

// ── תקצירי האקורדיונים בטופס (ספק 03 form §4.5, ספק 04 form §4.9) ──

function formPermitsState(values: CallConditionsValues): PermittedConditionsState {
  return {
    permittedDayCount: values.weekDays.length,
    hasPermittedHours: Boolean(values.startTime && values.endTime),
    permittedDeviceCount: values.deviceIds.length,
  };
}

/**
 * הטקסט כשלא נבחר יום, גם בתקציר וגם בשדה הבחירה עצמו: לפי "פתוחה כברירת מחדל" - "כל הימים",
 * או "לא הוגדרו" כשלא הוגדר דבר בחלון
 */
export function buildUnsetDaysText(values: CallConditionsValues, ruleKind: CallRuleKind): string {
  return isOpenByDefault(ruleKind, formPermitsState(values)) ? TEXTS.values.allDays : TEXTS.values.notSet;
}

/** שמות הימים שנבחרו; בלי ימים - לפי "פתוחה כברירת מחדל" */
export function buildDaysSummary(values: CallConditionsValues, ruleKind: CallRuleKind): string {
  if (values.weekDays.length === 0) {
    return buildUnsetDaysText(values, ruleKind);
  }
  return formatDaysSelection(weekDayNamesOf(values.weekDays));
}

/** שמות הימים מראשון עד שבת, בלי קשר לסדר שבו נבחרו */
export function weekDayNamesOf(weekDays: number[]): string[] {
  return WEEK_DAYS_IN_ORDER.filter((weekDay) => weekDays.includes(weekDay)).map(
    (weekDay) => TEXTS.weekDayNames[weekDay],
  );
}

/** הטקסט בשדה בחירת הימים, בתקציר ובחלון ההיתר של רשומה: שמות הימים, מופרדים בפסיק */
export function formatDaysSelection(selectedDayNames: string[]): string {
  return selectedDayNames.join(TEXTS.values.daysSeparator);
}

/** כשמוגדרת לפחות שעה אחת - הטווח (LTR), עם "--:--" לצד החסר. אחרת לפי "פתוחה כברירת מחדל" */
export function buildHoursSummary(
  values: CallConditionsValues,
  ruleKind: CallRuleKind,
): { text: string; isTimeRange: boolean } {
  const emptyTime = FORM_TEXTS.conditions.timePlaceholder;
  if (values.startTime || values.endTime) {
    return { text: formatTimeRange(values.startTime || emptyTime, values.endTime || emptyTime), isTimeRange: true };
  }
  const text = isOpenByDefault(ruleKind, formPermitsState(values)) ? TEXTS.values.allDay : TEXTS.values.notSet;
  return { text, isTimeRange: false };
}

/**
 * הטקסט כשאין מכשיר נבחר, גם בתקציר וגם בשדה הבחירה עצמו: לפי "פתוחה כברירת מחדל" - "כל המכשירים",
 * או "לא הוגדרו" כשלא הוגדר דבר בחלון. מתעדכן מיד כשמשנים שדה אחר בחלון
 */
export function buildUnsetDevicesText(values: CallConditionsValues, ruleKind: CallRuleKind): string {
  return isOpenByDefault(ruleKind, formPermitsState(values)) ? TEXTS.values.allDevices : TEXTS.values.notSet;
}

/** מכשיר אחד - השם שלו; כמה - מספר המכשירים; אף אחד - לפי "פתוחה כברירת מחדל" */
export function buildDevicesSummary(values: CallConditionsValues, devices: DeviceDto[], ruleKind: CallRuleKind): string {
  if (values.deviceIds.length === 0) {
    return buildUnsetDevicesText(values, ruleKind);
  }
  const selectedDeviceNames = devices
    .filter((device) => values.deviceIds.includes(device.idntDevice))
    .map((device) => device.textDeviceName);
  // כל עוד רשימת המכשירים לא נטענה, אין שמות - רק מספר המכשירים
  if (selectedDeviceNames.length !== values.deviceIds.length) {
    return TEXTS.values.devicesCount(values.deviceIds.length);
  }
  return formatDevicesSelection(selectedDeviceNames);
}

/** הטקסט בשדה בחירת המכשירים, בתקציר ובחלון ההיתר של רשומה (ספק 00 §5) */
export function formatDevicesSelection(selectedDeviceNames: string[]): string {
  if (selectedDeviceNames.length === 1) {
    return selectedDeviceNames[0];
  }
  return TEXTS.values.devicesCount(selectedDeviceNames.length);
}

// ── ערכי התצוגה של רשומה שמורה (ספק 03 overview §3, ספק 04 overview §3) ──

function recordPermitsState(record: PermittedCallConditionsDto): PermittedConditionsState {
  return {
    permittedDayCount: record.numbDayOfWeekList.length,
    hasPermittedHours: record.timePermitStart !== null && record.timePermitEnd !== null,
    permittedDeviceCount: record.idntDeviceList.length,
  };
}

/** הוגדר ברשומה חלון היתר - לפחות שדה אחד */
export function hasPermitWindow(record: PermittedCallConditionsDto): boolean {
  return isRestrictionOpenByDefault(recordPermitsState(record));
}

/**
 * חלון ההיתר של רשומה כשורה אחת, לפי סדר השורות בטופס: ימים · שעות · מכשירים, למשל "שישי · טלפון משרד".
 * ימים ומכשירים מופיעים רק כשהוגדרו; השעות - רק בפעולה שיש בה שעות (windowFields).
 * הגבלה שלא הוגדר בה דבר מוצגת "לא הוגדר": אין בה חלון היתר.
 * E-8: הרשומה מחזיקה מזהי מכשירים בלבד, והשם נלקח מרשימת מכשירי הפנימייה (deviceNameOf, features/records/deviceNames)
 */
export function buildPermitWindowValue(
  record: PermittedCallConditionsDto,
  ruleKind: CallRuleKind,
  windowFields: PermitWindowFields,
  deviceNameOf: DeviceNameResolver,
): string {
  const parts: string[] = [];

  if (record.numbDayOfWeekList.length > 0) {
    parts.push(formatDaysSelection(weekDayNamesOf(record.numbDayOfWeekList)));
  }
  const hoursPart = windowFields.includes("hours") ? buildWindowHoursPart(record, ruleKind) : null;
  if (hoursPart !== null) {
    parts.push(hoursPart);
  }
  if (record.idntDeviceList.length > 0) {
    parts.push(formatDevicesSelection(buildPermittedDeviceNames(record, deviceNameOf)));
  }

  return parts.length > 0 ? parts.join(TEXTS.values.windowPartsSeparator) : TEXTS.values.noPermitWindow;
}

/**
 * השעות בשורת החלון: הטווח, או "כל היום" לפי "פתוחה כברירת מחדל" - בהיתר תמיד, ובהגבלה כששדה אחר מגדיר את החלון.
 * null = בהגבלה שלא הוגדר בה דבר אין מה להציג
 */
function buildWindowHoursPart(record: PermittedCallConditionsDto, ruleKind: CallRuleKind): string | null {
  const { timePermitStart, timePermitEnd } = record;
  if (timePermitStart !== null && timePermitEnd !== null) {
    // הטווח מבודד כ-LTR, כי הוא חלק ממחרוזת אחת
    return isolateLtr(formatTimeRange(timePermitStart, timePermitEnd));
  }
  return isOpenByDefault(ruleKind, recordPermitsState(record)) ? TEXTS.values.allDay : null;
}

/** שמות המכשירים של חלון ההיתר - גם כשבכרטיס מוצג רק מספרם, החיפוש בהיסטוריה מוצא לפיהם */
export function buildPermittedDeviceNames(record: PermittedCallConditionsDto, deviceNameOf: DeviceNameResolver): string[] {
  return record.idntDeviceList.map(deviceNameOf);
}

/** "הגבלה מלאה" / "הגבלת משך שיחה - עד X דק׳", ובהיתר "היתר מלא" / "היתר עם הגבלת משך - עד X דק׳" */
export function buildDurationTypeLabel(durationMinutes: number | null, ruleKind: CallRuleKind): string {
  const labels = TEXTS.typeLabels[ruleKind];
  return durationMinutes === null ? labels.full : labels.limited(durationMinutes);
}

import type { DeviceNameResolver } from "@/features/records/deviceNames";
import {
  PERMIT_WINDOW_FIELDS,
  buildDurationTypeLabel,
  buildPermitWindowValue,
  buildPermittedDeviceNames,
  hasPermitWindow,
} from "@/features/records/form/call-conditions/callConditionsLogic";
import {
  buildDecisionDetailItems,
  decisionSearchParts,
  type DetailItem,
} from "@/features/records/history/card/recordDetails";
import { sortHistoryRecords, type HistorySortOption } from "@/features/records/history/historySort";
import {
  RESTRICTION_SCOPE_CODE,
  type SourceRestrictionSummaryDto,
  type TraineePhonePermitRecordDto,
  type TraineePhoneRecordDto,
} from "@/types/phone-exceptions.schema";
import { formatDateRange } from "@/utils/dates";
import { isolateLtr, filterBySearchQuery } from "@/utils/text";
import { NUMBER_RESTRICTIONS_TEXTS } from "./numberRestrictionsTexts";

const TEXTS = NUMBER_RESTRICTIONS_TEXTS;

// ── סוג הרשומה וזיהויה ──

/** סוג הרשומה ברשימת המספרים, בשם של הקליינט: נגזר מהדגל isPermit של השרת (C-10) */
export type TraineePhoneRecordType = "restriction" | "permit";

export function recordTypeOf(record: Pick<TraineePhoneRecordDto, "isPermit">): TraineePhoneRecordType {
  return record.isPermit ? "permit" : "restriction";
}

/** להגבלות ולהיתרים יש טבלאות נפרדות, ולכן רשומה מזוהה לפי הסוג והמזהה יחד */
export interface NumberRecordRef {
  type: TraineePhoneRecordType;
  id: number;
}

const RECORD_KEY_SEPARATOR = "-";
const RECORD_KEY_PATTERN = /^(restriction|permit)-(\d+)$/;

/** המפתח בכתובת העריכה ובכרטיס הפתוח, למשל "permit-12" */
export function buildNumberRecordKey({ type, id }: NumberRecordRef): string {
  return `${type}${RECORD_KEY_SEPARATOR}${id}`;
}

/** הרשומה מתוך המפתח, או null כשהמפתח לא תקין */
export function parseNumberRecordKey(recordKey: string | undefined): NumberRecordRef | null {
  const match = recordKey ? RECORD_KEY_PATTERN.exec(recordKey) : null;
  if (!match) return null;
  const [, type, id] = match;
  return { type: type as TraineePhoneRecordType, id: Number(id) };
}

/** הסוג והמזהה של רשומה, בלי שאר השדות שלה (למשל לטופס שנפתח עליה) */
export function numberRecordRefOf(record: Pick<TraineePhoneRecordDto, "isPermit" | "id">): NumberRecordRef {
  return { type: recordTypeOf(record), id: record.id };
}

/** המפתח של רשומה בהיסטוריה: הכרטיס הפתוח והרשומה שנשמרה */
export function numberRecordKeyOf(record: Pick<TraineePhoneRecordDto, "isPermit" | "id">): string {
  return buildNumberRecordKey(numberRecordRefOf(record));
}

export function matchesNumberRecordRef(
  record: Pick<TraineePhoneRecordDto, "isPermit" | "id">,
  recordRef: NumberRecordRef,
): boolean {
  return recordTypeOf(record) === recordRef.type && record.id === recordRef.id;
}

const CARD_DOM_ID_PREFIX = "number-record-card-";

/** מזהה ה-DOM של כרטיס, כדי לגלול אליו אחרי שמירה */
export function numberRecordCardDomId(recordKey: string): string {
  return `${CARD_DOM_ID_PREFIX}${recordKey}`;
}

// ── ההגבלה שעליה יושב היתר (ספק 04 overview §2.2, §3) ──

/**
 * היקף ההגבלה כפי שהקליינט מציג אותו (C-9): השרת מחזיר את קוד ה-DECODE ואת הפנימיות, והתווית נגזרת כאן -
 * "national": כללית בלי פנימיות; "institute": כללית המצומצמת לפנימיות; "trainee": הגבלה של החניך
 */
export type PhoneRestrictionScope = "national" | "institute" | "trainee";

type RestrictionScopeFields = Pick<SourceRestrictionSummaryDto, "codeRestrictionScope" | "institutes">;

export function scopeOf({ codeRestrictionScope, institutes }: RestrictionScopeFields): PhoneRestrictionScope {
  if (codeRestrictionScope === RESTRICTION_SCOPE_CODE.trainee) return "trainee";
  return institutes.length > 0 ? "institute" : "national";
}

/** "הגבלה ארצית" / "הגבלת פנימייה – {פנימייה}" / "הגבלה לחניך". כמה פנימיות - מופרדות בפסיק */
export function buildScopeLabel(restriction: RestrictionScopeFields): string {
  switch (scopeOf(restriction)) {
    case "national":
      return TEXTS.scopes.national;
    case "institute": {
      const instituteNames = restriction.institutes
        .map((institute) => institute.name)
        .join(TEXTS.scopes.institutesSeparator);
      return TEXTS.scopes.institute(instituteNames);
    }
    case "trainee":
      return TEXTS.scopes.trainee;
  }
}

/** הפירוט החופשי של הגבלת המקור, או "ללא פירוט" (הסיבה מהרשימה אינה נשמרת - I-23) */
export function buildRestrictionReasonText(restriction: Pick<SourceRestrictionSummaryDto, "textReason">): string {
  return restriction.textReason || TEXTS.card.noReason;
}

/**
 * סוג ההגבלה שעליה יושב היתר: "הגבלה מלאה" / "הגבלת משך שיחה - עד X דק׳". מוצג בכל מקום שבו ההגבלה מוצגת,
 * כי על הגבלת משך ההיתר חייב להיות ארוך ממנה. הגבלה כללית של "חוסאם" היא תמיד מלאה
 */
export function buildSourceRestrictionTypeLabel(restriction: Pick<SourceRestrictionSummaryDto, "numbDurationLimit">): string {
  return buildDurationTypeLabel(restriction.numbDurationLimit, "restriction");
}

/** "היתר בתוך ההגבלה: {החלון}" של ההגבלה שעליה יושב היתר, או null כשלא הוגדר בה חלון היתר */
export function buildSourceRestrictionWindowText(
  restriction: SourceRestrictionSummaryDto,
  deviceNameOf: DeviceNameResolver,
): string | null {
  if (!hasPermitWindow(restriction)) return null;
  const permitWindow = buildPermitWindowValue(restriction, "restriction", PERMIT_WINDOW_FIELDS.numberRecord, deviceNameOf);
  return TEXTS.card.sourcePermitWindow(permitWindow);
}

const LINE_BREAK = "\n";

/**
 * "חל על הגבלה": "{היקף} · {טווח}", ומתחתיו - כל אחד בשורה משלו - סוג ההגבלה, וחלון ההיתר שבתוכה כשהוגדר.
 * הטווח מבודד כ-LTR, כי הוא חלק ממחרוזת אחת
 */
export function buildOnRestrictionValue(permit: TraineePhonePermitRecordDto, deviceNameOf: DeviceNameResolver): string {
  const { sourceRestriction } = permit;
  const range = formatDateRange(sourceRestriction.dateStart, sourceRestriction.dateEnd);
  const scopeAndRange = [buildScopeLabel(sourceRestriction), isolateLtr(range)].join(TEXTS.values.partsSeparator);
  const lines = [scopeAndRange, buildSourceRestrictionTypeLabel(sourceRestriction)];

  const permitWindowText = buildSourceRestrictionWindowText(sourceRestriction, deviceNameOf);
  if (permitWindowText !== null) {
    lines.push(permitWindowText);
  }
  return lines.join(LINE_BREAK);
}

// ── ערכי התצוגה של רשומה (ספק 04 overview §3, history §3) ──

export function buildNumberRecordDateRange(record: TraineePhoneRecordDto): string {
  return formatDateRange(record.dateStart, record.dateEnd);
}

/** "הגבלה מלאה" / "הגבלת משך שיחה - עד X דק׳", ובהיתר "היתר מלא" / "היתר עם הגבלת משך - עד X דק׳" */
export function buildNumberRecordTypeLabel(record: TraineePhoneRecordDto): string {
  return buildDurationTypeLabel(record.numbDurationLimit, recordTypeOf(record));
}

/**
 * חלון ההיתר של הרשומה כשורה אחת: ימים · שעות · מכשירים. בהגבלה - ההיתר שבתוכה ("לא הוגדר" כשאין);
 * בהיתר - התנאים שלו, ושעות שלא הוגדרו מוצגות "כל היום"
 */
function buildNumberRecordPermitWindow(record: TraineePhoneRecordDto, deviceNameOf: DeviceNameResolver): string {
  return buildPermitWindowValue(record, recordTypeOf(record), PERMIT_WINDOW_FIELDS.numberRecord, deviceNameOf);
}

/**
 * הפרטים בכרטיס פתוח, לפי הסדר בספק 04 history §3.2 (בכל שורה - הפרט הימני ראשון).
 * המספר, תגית הסוג והתאריכים כבר מופיעים בתקציר הכרטיס, ולכן לא חוזרים כאן. שמות המכשירים - מרשימת מכשירי הפנימייה (E-8)
 */
export function buildNumberRecordDetails(record: TraineePhoneRecordDto, deviceNameOf: DeviceNameResolver): DetailItem[] {
  const recordType = recordTypeOf(record);
  const details: DetailItem[] = [
    { key: "type", label: TEXTS.details.type, value: buildNumberRecordTypeLabel(record), isFullWidth: true },
  ];

  if (record.isPermit) {
    details.push({
      key: "onRestriction",
      label: TEXTS.details.onRestriction,
      value: buildOnRestrictionValue(record, deviceNameOf),
      isFullWidth: true,
    });
  }

  details.push(
    {
      key: "permitWindow",
      label: TEXTS.details.permitWindow[recordType],
      value: buildNumberRecordPermitWindow(record, deviceNameOf),
      isFullWidth: true,
    },
    ...buildDecisionDetailItems(record),
  );
  return details;
}

// ── חיפוש ומיון (ספק 04 history §4, ספק 00 §4.1) ──

/** ההגבלה שעליה יושב היתר, כפי שהחיפוש בודק אותה: ההיקף, הסוג, וחלון ההיתר שבתוכה כשהוגדר */
function buildSourceRestrictionSearchParts(
  restriction: SourceRestrictionSummaryDto,
  deviceNameOf: DeviceNameResolver,
): string[] {
  return [
    buildScopeLabel(restriction),
    buildSourceRestrictionTypeLabel(restriction),
    buildSourceRestrictionWindowText(restriction, deviceNameOf) ?? "",
  ];
}

/** הערכים הגלויים של הרשומה, שהחיפוש בודק */
function buildNumberRecordSearchParts(record: TraineePhoneRecordDto, deviceNameOf: DeviceNameResolver): string[] {
  const recordType = recordTypeOf(record);
  const sourceRestrictionParts = record.isPermit
    ? buildSourceRestrictionSearchParts(record.sourceRestriction, deviceNameOf)
    : [];
  return [
    record.textPhoneNumber,
    TEXTS.recordTypes[recordType],
    buildNumberRecordTypeLabel(record),
    ...sourceRestrictionParts,
    ...decisionSearchParts(record),
    // שורת החלון כוללת את שמות הימים; שמות המכשירים נוספים בנפרד, כי השורה מציגה רק את מספרם כשיש כמה
    buildNumberRecordPermitWindow(record, deviceNameOf),
    ...buildPermittedDeviceNames(record, deviceNameOf),
    buildNumberRecordDateRange(record),
    record.dateStart,
    record.dateEnd,
  ];
}

export function filterAndSortNumberRecords(
  records: TraineePhoneRecordDto[],
  searchQuery: string,
  sort: HistorySortOption,
  deviceNameOf: DeviceNameResolver,
): TraineePhoneRecordDto[] {
  const searchPartsOf = (record: TraineePhoneRecordDto) => buildNumberRecordSearchParts(record, deviceNameOf);
  return sortHistoryRecords(filterBySearchQuery(records, searchQuery, searchPartsOf), sort);
}

/**
 * "מוצגים X הגבלות והיתרים" מתחת לחיפוש, לפי הרשומות שמוצגות אחרי החיפוש.
 * רשומה אחת - לפי הסוג שלה: "מוצגת הגבלה אחת" / "מוצג היתר אחד"
 */
export function buildNumberRecordsCountText(visibleRecords: TraineePhoneRecordDto[]): string {
  if (visibleRecords.length === 1) {
    return TEXTS.toolbar.resultsCount.single[recordTypeOf(visibleRecords[0])];
  }
  return TEXTS.toolbar.resultsCount.several(visibleRecords.length);
}

import {
  conditionsValuesFromRecord,
  createNewConditionsValues,
  toConditionsInput,
  validateDuration,
  type CallConditionsValues,
} from "@/features/records/form/call-conditions/callConditionsLogic";
import { createDefaultDateRange, validateDateRange } from "@/features/records/form/dateRangeLogic";
import {
  createBasedOnDecisionValues,
  createEmptyDecisionValues,
  decisionValuesFromRecord,
  toApprovalInput,
  validateDecision,
  type DecisionValues,
  type ValidatedDecision,
} from "@/features/records/form/decision/decisionLogic";
import {
  CALL_FORM_SERVER_FIELD_SLOTS,
  mapServerFieldErrors,
  removeEmptyErrors,
  type CallFormErrorSlot,
  type FormErrors,
} from "@/features/records/form/formErrors";
import type { FormStartingPoint } from "@/features/records/form/formStartingPoint";
import type { ISODateString } from "@/types/common.schema";
import type {
  CreateTraineeRestrictionRequest,
  TraineeRestrictionRecordDto,
  TraineeRestrictionSaveFields,
  UpdateTraineeRestrictionRequest,
} from "@/types/trainee-restrictions.schema";

// ── ערכי הטופס ──

export interface TraineeRestrictionFormValues extends CallConditionsValues, DecisionValues {}

/**
 * בהגבלה לחניך אין שעות (ספק 03 overview §2.1). שדות השעות נשארים בחוזה המשותף, ולכן רשומה שנשמרה בעבר עם שעות
 * נטענת בלעדיהן - וכך הטופס שולח אותן תמיד כ-null
 */
const WITHOUT_HOURS = { startTime: "", endTime: "" } as const;

/**
 * ערכי פתיחה (ספק 03 form §4.1): הגבלה חדשה, עריכה של רשומה, או הגבלה חדשה על בסיס רשומה שהסתיימה -
 * הסוג והתנאים, הסיבה והפירוט עוברים; התאריכים, הגורם המאשר והקובץ חדשים
 */
export function createInitialTraineeRestrictionValues(
  startingPoint: FormStartingPoint<TraineeRestrictionRecordDto>,
  today: ISODateString,
): TraineeRestrictionFormValues {
  switch (startingPoint.kind) {
    case "new":
      return { ...createNewConditionsValues(today), ...createEmptyDecisionValues() };
    case "edit":
      return {
        ...conditionsValuesFromRecord(startingPoint.record),
        ...WITHOUT_HOURS,
        ...decisionValuesFromRecord(startingPoint.record),
      };
    case "basedOn":
      return {
        ...conditionsValuesFromRecord(startingPoint.record),
        ...WITHOUT_HOURS,
        ...createDefaultDateRange(today),
        ...createBasedOnDecisionValues(startingPoint.record),
      };
  }
}

// ── שגיאות ──

/** בטופס הזה אין שעות, ולכן גם אין להן מקום שגיאה */
export type TraineeRestrictionErrorSlot = Exclude<CallFormErrorSlot, "hours">;

export type TraineeRestrictionFormErrors = FormErrors<TraineeRestrictionErrorSlot>;

/** מקומות השגיאה בטופס, לפי סדר ההופעה שלהם מלמעלה למטה */
export const RESTRICTION_ERROR_SLOTS: readonly TraineeRestrictionErrorSlot[] = [
  "duration",
  "dates",
  "days",
  "devices",
  "reason",
  "details",
  "approver",
  "file",
];

/** השדה שמקבל פוקוס כשיש שגיאה במקום הזה */
export const RESTRICTION_FIELD_IDS: Record<TraineeRestrictionErrorSlot, string> = {
  dates: "restriction-start-date",
  duration: "restriction-duration",
  days: "restriction-days",
  devices: "restriction-devices",
  reason: "restriction-reason",
  details: "restriction-details",
  approver: "restriction-approver",
  file: "restriction-file",
};

// ── ולידציה (ספק 03 form §5, ובנוסף סיבה וגורם מאשר חובה - ספק 00 §4.3) ──

/** כל הכללים רצים יחד, ובכל מקום מוצגת רק השגיאה הראשונה */
export function validateTraineeRestrictionForm(values: TraineeRestrictionFormValues): TraineeRestrictionFormErrors {
  return removeEmptyErrors<TraineeRestrictionErrorSlot>({
    duration: validateDuration(values),
    dates: validateDateRange(values),
    ...validateDecision(values),
  });
}

/**
 * שגיאות שרת (400) → מקומות בטופס (ספק 03 form §6.3), לפי שמות השדות של השרת (C-4).
 * לשעות אין שדה בטופס הזה, ולכן שגיאה עליהן לא מקבלת מקום - והטופס מציג את שגיאת השמירה הכללית
 */
export function mapTraineeRestrictionServerErrors(fieldErrors: Record<string, string>): TraineeRestrictionFormErrors {
  // שגיאת השעות נקשרת למשתנה רק כדי להישאר מחוץ לשגיאות שמוצגות
  const { hours: _hoursError, ...visibleErrors } = mapServerFieldErrors(fieldErrors, CALL_FORM_SERVER_FIELD_SLOTS);
  return visibleErrors;
}

// ── בניית הבקשה (ספק 03 form §4.7, §6.1) ──

export function buildCreateTraineeRestrictionRequest(
  values: TraineeRestrictionFormValues,
  decision: ValidatedDecision,
  traineeId: number,
): CreateTraineeRestrictionRequest {
  return { idntTraineeList: [traineeId], ...buildSaveFields(values, decision) };
}

export function buildUpdateTraineeRestrictionRequest(
  values: TraineeRestrictionFormValues,
  decision: ValidatedDecision,
  record: TraineeRestrictionRecordDto,
): UpdateTraineeRestrictionRequest {
  // T-9: החניך נלקח בשרת מהרשומה הקודמת ולא נשלח
  return { idntPrevious: record.id, ...buildSaveFields(values, decision) };
}

/** השדות המשותפים ליצירה ולעדכון, בשמות השרת */
function buildSaveFields(values: TraineeRestrictionFormValues, decision: ValidatedDecision): TraineeRestrictionSaveFields {
  return {
    dateRestrictionStart: values.startDate,
    dateRestrictionEnd: values.endDate,
    ...toConditionsInput(values),
    textRestrictionReason: values.details,
    // I-23: קוד הסיבה מתקבל בשרת ולא נשמר עד שתהיה עמודה (pending-decisions)
    codeRestrictionReason: decision.reasonId,
    ...toApprovalInput(decision),
  };
}

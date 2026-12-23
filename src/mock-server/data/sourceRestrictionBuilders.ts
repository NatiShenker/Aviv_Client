import type { PermittedCallConditionsDto } from "@/types/common.schema";
import {
  RESTRICTION_SCOPE_CODE,
  type ExistingPermitDto,
  type GlobalPhoneRestrictionRecordDto,
  type SourceRestrictionSummaryDto,
  type TraineePhoneRestrictionRecordDto,
} from "@/types/phone-exceptions.schema";

/*
 * תקציר "הגבלת המקור" של היתר (SourceRestrictionSummaryDto), כמו שהשרת מרכיב אותו מ-AVIV_RESTRICTION_NUMBER
 * ומ-AVIV_INSTITUTES_RESTRICTION_NUMBER (ספק 04 overview §2.3). קוד ה-scope עובר כמו שהוא (C-9).
 * התקציר נושא גם את תנאי ההגבלה עצמה - המשך שלה וחלון ההיתר שבתוכה - לבחירת ההגבלה להיתר.
 * ההיתרים הקיימים תלויים בחניך, ולכן מתקבלים מבחוץ (ריק כשהתקציר שמור בתוך היתר).
 */

/** להגבלה כללית של "חוסאם" אין משך ואין חלון היתר: היא תמיד הגבלה מלאה */
const GENERAL_RESTRICTION_CONDITIONS: PermittedCallConditionsDto = {
  numbDurationLimit: null,
  timePermitStart: null,
  timePermitEnd: null,
  numbDayOfWeekList: [],
  idntDeviceList: [],
};

export function summarizeGlobalRestriction(
  restriction: GlobalPhoneRestrictionRecordDto,
  existingTraineePermits: ExistingPermitDto[] = [],
): SourceRestrictionSummaryDto {
  return {
    idntAvivRestrictionNumber: restriction.id,
    idntAvivTraineeRestrictionNumber: null,
    idntAvivListPhoneNumber: restriction.idntAvivListPhoneNumber,
    textPhoneNumber: restriction.textPhoneNumber,
    codeRestrictionScope: restriction.codeRestrictionScope,
    institutes: restriction.institutes,
    dateStart: restriction.dateStart,
    dateEnd: restriction.dateEnd,
    textReason: restriction.textReason,
    ...GENERAL_RESTRICTION_CONDITIONS,
    existingTraineePermits,
  };
}

/** הגבלת מספר שנוצרה לחניך ב"מבט": האב שלה בטבלת האב, שורת החניך, scope של חניך, והתנאים של ההגבלה */
export function summarizeTraineeRestriction(
  restriction: TraineePhoneRestrictionRecordDto,
  existingTraineePermits: ExistingPermitDto[] = [],
): SourceRestrictionSummaryDto {
  return {
    idntAvivRestrictionNumber: restriction.idntAvivRestrictionNumber,
    idntAvivTraineeRestrictionNumber: restriction.id,
    idntAvivListPhoneNumber: restriction.idntAvivListPhoneNumber,
    textPhoneNumber: restriction.textPhoneNumber,
    codeRestrictionScope: RESTRICTION_SCOPE_CODE.trainee,
    institutes: [],
    dateStart: restriction.dateStart,
    dateEnd: restriction.dateEnd,
    textReason: restriction.textReason,
    numbDurationLimit: restriction.numbDurationLimit,
    timePermitStart: restriction.timePermitStart,
    timePermitEnd: restriction.timePermitEnd,
    numbDayOfWeekList: restriction.numbDayOfWeekList,
    idntDeviceList: restriction.idntDeviceList,
    existingTraineePermits,
  };
}

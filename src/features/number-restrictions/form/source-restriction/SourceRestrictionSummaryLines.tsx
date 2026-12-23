import { useDeviceNameResolver } from "@/features/records/deviceNames";
import type { SourceRestrictionSummaryDto } from "@/types/phone-exceptions.schema";
import { formatDateRange } from "@/utils/dates";
import {
  buildRestrictionReasonText,
  buildScopeLabel,
  buildSourceRestrictionTypeLabel,
  buildSourceRestrictionWindowText,
} from "../../numberRestrictionsLogic";
import { NUMBER_RESTRICTIONS_TEXTS } from "../../numberRestrictionsTexts";

interface SourceRestrictionSummaryLinesProps {
  restriction: SourceRestrictionSummaryDto;
}

/**
 * שורות ההגבלה: היקף, סוג ההגבלה, טווח התאריכים והפירוט שלה, וחלון ההיתר שבתוכה כשהוגדר (ספק 04 form §3.2.1).
 * הסוג מוצג תמיד: על הגבלת משך ההיתר חייב להיות ארוך ממנה
 */
export default function SourceRestrictionSummaryLines({ restriction }: SourceRestrictionSummaryLinesProps) {
  // E-8: חלון ההיתר מחזיק מזהי מכשירים; השמות מרשימת מכשירי הפנימייה
  const deviceNameOf = useDeviceNameResolver();
  const permitWindowText = buildSourceRestrictionWindowText(restriction, deviceNameOf);

  return (
    <>
      <p className="text-base font-medium text-text-primary">{buildScopeLabel(restriction)}</p>
      <p className="mt-1 text-sm text-text-primary">{buildSourceRestrictionTypeLabel(restriction)}</p>
      <p className="mt-1 text-sm text-text-muted">
        <span dir="ltr">{formatDateRange(restriction.dateStart, restriction.dateEnd)}</span>
        {NUMBER_RESTRICTIONS_TEXTS.values.partsSeparator}
        {buildRestrictionReasonText(restriction)}
      </p>
      {permitWindowText !== null && <p className="mt-1 text-sm text-text-muted">{permitWindowText}</p>}
    </>
  );
}

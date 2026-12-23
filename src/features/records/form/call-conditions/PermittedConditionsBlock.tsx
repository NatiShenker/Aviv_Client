import { useMemo } from "react";
import { IpsButton } from "ui-library";
import { buildDeviceOptions } from "@/features/institutes/organizationLogic";
import type { FieldOption } from "@/shared/components/form/formControls";
import { useFormControls } from "@/shared/components/form/FormControlsProvider";
import FormSection from "@/shared/components/form/FormSection";
import { EXPANDED_TOUCH_TARGET_SX } from "@/shared/components/touchTarget";
import type { AsyncResource } from "@/shared/hooks/useAsyncResource";
import type { DeviceDto, WingDto } from "@/types/organization.schema";
import { FORM_TEXTS } from "../formTexts";
import {
  buildDaysSummary,
  buildDevicesSummary,
  buildHoursSummary,
  buildUnsetDaysText,
  buildUnsetDevicesText,
  formatDaysSelection,
  formatDevicesSelection,
  type CallConditionsValues,
  type CallRuleKind,
  type OpenConditions,
  type PermitWindowFields,
  type PermittedCondition,
} from "./callConditionsLogic";
import { CALL_CONDITIONS_TEXTS } from "./callConditionsTexts";
import ConditionAccordion from "./ConditionAccordion";
import { WEEK_DAYS_IN_ORDER } from "./weekDays";

const TEXTS = FORM_TEXTS.conditions;

// הפניה קבועה, כדי שרשימה ריקה לא תיחשב "רשימה חדשה" בכל רינדור
const NO_DEVICES: DeviceDto[] = [];

// ימי השבוע קבועים בקוד (weekDays), ולכן לרשימה אין מצבי טעינה וכשל
const WEEK_DAY_OPTIONS: FieldOption[] = WEEK_DAYS_IN_ORDER.map((weekDay) => ({
  value: weekDay,
  label: CALL_CONDITIONS_TEXTS.weekDayNames[weekDay],
}));

interface PermittedConditionsBlockProps {
  title: string;
  /** קובע את הטקסט של שדה שלא הוגדר ("כל היום" / "לא הוגדרו") */
  ruleKind: CallRuleKind;
  /** השורות שהטופס מציג. הן קבועות לפעולה: בהגבלות לחניך אין שעות (PERMIT_WINDOW_FIELDS) */
  windowFields: PermitWindowFields;
  values: CallConditionsValues;
  errors: { days?: string; hours?: string; devices?: string };
  openConditions: OpenConditions;
  onToggleCondition: (condition: PermittedCondition) => void;
  devices: AsyncResource<DeviceDto[]>;
  /** אגפי הפנימייה - המכשירים מקובצים לפיהם */
  wings: WingDto[];
  /** מזהי השדות, כדי שהטופס יוכל להעביר פוקוס לשדה עם שגיאה. hours - רק בטופס שמציג שעות */
  fieldIds: { days: string; hours?: string; devices: string };
  onWeekDaysChange: (weekDays: number[]) => void;
  /** רק בטופס שמציג שעות */
  onStartTimeChange?: (startTime: string) => void;
  onEndTimeChange?: (endTime: string) => void;
  onDeviceIdsChange: (deviceIds: number[]) => void;
}

/**
 * בלוק חלון ההיתר: הימים, השעות והמכשירים (ספק 03 form §3.3, ספק 04 form §3.5). בהגבלה זה החלון שבו ההגבלה
 * לא חלה, והבלוק זהה בשני סוגי ההגבלה; בהיתר למספר אלה התנאים של ההיתר. השדות חלים יחד
 */
export default function PermittedConditionsBlock({
  title,
  ruleKind,
  windowFields,
  values,
  errors,
  openConditions,
  onToggleCondition,
  devices,
  wings,
  fieldIds,
  onWeekDaysChange,
  onStartTimeChange,
  onEndTimeChange,
  onDeviceIdsChange,
}: PermittedConditionsBlockProps) {
  const { MultiSelectField, TimeField } = useFormControls();
  const deviceList = devices.data ?? NO_DEVICES;
  const hoursSummary = buildHoursSummary(values, ruleKind);

  return (
    <FormSection title={title}>
      {windowFields.includes("days") && (
        <ConditionAccordion
          title={TEXTS.daysTitle}
          summary={buildDaysSummary(values, ruleKind)}
          isOpen={openConditions.days}
          onToggle={() => onToggleCondition("days")}
          error={errors.days}
        >
          <MultiSelectField
            id={fieldIds.days}
            label={TEXTS.pickDays}
            placeholder={buildUnsetDaysText(values, ruleKind)}
            options={WEEK_DAY_OPTIONS}
            value={values.weekDays}
            onChange={(weekDays) => onWeekDaysChange(weekDays.map(Number))}
            formatSelection={formatDaysSelection}
            error={Boolean(errors.days)}
          />
        </ConditionAccordion>
      )}

      {windowFields.includes("hours") && (
        <ConditionAccordion
          title={TEXTS.hoursTitle}
          summary={hoursSummary.isTimeRange ? <span dir="ltr">{hoursSummary.text}</span> : hoursSummary.text}
          isOpen={openConditions.hours}
          onToggle={() => onToggleCondition("hours")}
          error={errors.hours}
        >
          <div className="grid grid-cols-2 gap-2">
            <TimeField
              id={fieldIds.hours}
              label={TEXTS.startTime}
              aria-label={TEXTS.startTime}
              placeholder={TEXTS.timePlaceholder}
              clearButtonLabel={TEXTS.clearStartTime}
              value={values.startTime}
              error={Boolean(errors.hours)}
              onChange={onStartTimeChange}
            />
            <TimeField
              label={TEXTS.endTime}
              aria-label={TEXTS.endTime}
              placeholder={TEXTS.timePlaceholder}
              clearButtonLabel={TEXTS.clearEndTime}
              value={values.endTime}
              error={Boolean(errors.hours)}
              onChange={onEndTimeChange}
            />
          </div>
        </ConditionAccordion>
      )}

      {windowFields.includes("devices") && (
        <ConditionAccordion
          title={TEXTS.devicesTitle}
          summary={buildDevicesSummary(values, deviceList, ruleKind)}
          isOpen={openConditions.devices}
          onToggle={() => onToggleCondition("devices")}
          error={errors.devices}
        >
          <DevicesSelect
            id={fieldIds.devices}
            devices={devices}
            wings={wings}
            selectedDeviceIds={values.deviceIds}
            unsetDevicesText={buildUnsetDevicesText(values, ruleKind)}
            onChange={onDeviceIdsChange}
            hasError={Boolean(errors.devices)}
          />
        </ConditionAccordion>
      )}
    </FormSection>
  );
}

interface DevicesSelectProps {
  id: string;
  devices: AsyncResource<DeviceDto[]>;
  wings: WingDto[];
  selectedDeviceIds: number[];
  /** הטקסט בשדה כשאין מכשיר נבחר - אותו טקסט כמו בתקציר */
  unsetDevicesText: string;
  onChange: (deviceIds: number[]) => void;
  hasError: boolean;
}

/**
 * המכשירים מקובצים לפי אגף, כי בפנימייה יכולים להיות הרבה מכשירים. אין אפשרות "הכל": בלי בחירה השדה מציג
 * את הכלל "פתוחה כברירת מחדל", כמו התקציר - "כל המכשירים", או "לא הוגדרו" כשלא הוגדר דבר בחלון.
 * כשרשימת המכשירים לא נטענה - הודעה ו"טעינה מחדש" (ספק 03 form §7)
 */
function DevicesSelect({
  id,
  devices,
  wings,
  selectedDeviceIds,
  unsetDevicesText,
  onChange,
  hasError,
}: DevicesSelectProps) {
  const { MultiSelectField } = useFormControls();
  const hasFailed = devices.status === "error";
  const options = useMemo(() => buildDeviceOptions(devices.data ?? NO_DEVICES, wings), [devices.data, wings]);
  // כשנבחרו מכשירים אבל הרשימה עוד לא נטענה (או נכשלה), אין שמות להציג - השדה נשאר ריק ולא מציג את הכלל בטעות
  const placeholder = selectedDeviceIds.length === 0 ? unsetDevicesText : undefined;

  return (
    <div>
      <MultiSelectField
        id={id}
        label={TEXTS.pickDevice}
        placeholder={placeholder}
        options={options}
        value={selectedDeviceIds}
        onChange={(deviceIds) => onChange(deviceIds.map(Number))}
        formatSelection={formatDevicesSelection}
        error={hasError || hasFailed}
        helperText={hasFailed ? TEXTS.devicesLoadFailed : undefined}
      />
      {hasFailed && (
        <IpsButton variant="text" size="small" sx={EXPANDED_TOUCH_TARGET_SX} onClick={devices.reload}>
          {TEXTS.retry}
        </IpsButton>
      )}
    </div>
  );
}

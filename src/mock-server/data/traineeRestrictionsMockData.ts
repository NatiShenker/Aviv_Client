import type { TraineeRestrictionRecordDto } from "@/types/trainee-restrictions.schema";
import { daysFromToday } from "../mockDates";
import { DEVICES_MOCK_DATA } from "./devicesMockData";
import { buildAuditMetadata, buildDecisionApproval } from "./recordMetadataBuilders";
import type { StoredRecord } from "./storedRecords";
import {
  TRAINEES_MOCK_DATA,
  showcaseEndedRecordCount,
  showcaseRankOf,
  type TraineeMockRecord,
} from "./traineesMockData";

// ימי השבוע כפי שהם נשמרים ב-NUMB_DAY_OF_WEEK: 1 = ראשון עד 7 = שבת
const FRIDAY = 6;
const SATURDAY = 7;

/**
 * תנאי ההגבלה, בלי התאריכים. הימים והמכשירים הם חלון ההיתר שבתוך ההגבלה - החלון שבו היא לא חלה.
 * בהגבלה לחניך אין שעות (ספק 03 overview §2.1)
 */
interface RestrictionTerms {
  /** null = הגבלה מלאה; מספר = הגבלת משך שיחה בדקות */
  durationMinutes: number | null;
  /** ימי השבוע של חלון ההיתר. ריק = לא הוגדרו ימים */
  permittedDays: number[];
  /** כמה ממכשירי הפנימייה בחלון ההיתר. 0 = לא הוגדרו מכשירים */
  permittedDeviceCount: number;
  /** הפירוט החופשי (TEXT_RESTRICTION_REASON) */
  details: string;
}

interface RestrictionDates {
  startDaysFromToday: number;
  endDaysFromToday: number;
}

interface Distribution {
  every: number;
  offset: number;
}

interface CurrentRestrictionSchedule extends RestrictionTerms, RestrictionDates {
  description: string;
  /** החניכים שמקבלים את הרשומה: אלה שהמיקום שלהם ברשימה מתחלק ב-every עם שארית offset */
  appliesTo: Distribution;
}

// ── הגבלות פעילות ועתידיות ──
// הן קובעות את התגית "מוגבל עד" ואת הסינון ברשימת החניכים, ולכן מפוזרות רק על חלק מהחניכים
const CURRENT_RESTRICTION_SCHEDULES: CurrentRestrictionSchedule[] = [
  {
    description: "הגבלה מלאה פעילה",
    appliesTo: { every: 8, offset: 2 },
    durationMinutes: null,
    startDaysFromToday: -5,
    endDaysFromToday: 10,
    permittedDays: [],
    permittedDeviceCount: 0,
    details: "",
  },
  {
    description: "הגבלת משך שיחה פעילה, עם היתר בסוף השבוע",
    appliesTo: { every: 8, offset: 5 },
    durationMinutes: 15,
    startDaysFromToday: -2,
    endDaysFromToday: 20,
    permittedDays: [FRIDAY, SATURDAY],
    permittedDeviceCount: 0,
    details: "לפי החלטת צוות הטיפול. ייבחן מחדש בסוף התקופה.",
  },
  {
    description: "הגבלה מלאה עתידית, עם היתר לפי יום ומכשירים",
    appliesTo: { every: 11, offset: 7 },
    durationMinutes: null,
    startDaysFromToday: 3,
    endDaysFromToday: 10,
    permittedDays: [FRIDAY],
    permittedDeviceCount: 2,
    details: "",
  },
];

// ── הגבלות שהסתיימו: ההיסטוריה של רוב החניכים ──
// כל חניך מקבל וריאציות אחרות לפי המיקום שלו ברשימה, כדי שכל ערך תצוגה יופיע
const ENDED_RESTRICTION_VARIANTS: RestrictionTerms[] = [
  { durationMinutes: null, permittedDays: [], permittedDeviceCount: 0, details: "" },
  {
    durationMinutes: null,
    permittedDays: [FRIDAY, SATURDAY],
    permittedDeviceCount: 0,
    details: "",
  },
  {
    durationMinutes: null,
    permittedDays: [],
    permittedDeviceCount: 1,
    details: "שיחות מותרות רק מטלפון משרד הפנימייה.",
  },
  // הגבלת משך עם חלון היתר: מחוץ לחלון השיחות מוגבלות במשך, ובתוכו אין הגבלת משך
  {
    durationMinutes: 10,
    permittedDays: [FRIDAY],
    permittedDeviceCount: 2,
    details: "לפי בקשת ההורים, בתיאום עם רכז החינוך.",
  },
  { durationMinutes: 20, permittedDays: [], permittedDeviceCount: 0, details: "" },
];

// ── חניכי התצוגה (הראשונים ברשימה): הגבלה פעילה ועתידית, והיסטוריה מלאה ──
const SHOWCASE_CURRENT_SCHEDULES: (RestrictionTerms & RestrictionDates)[] = [
  {
    durationMinutes: 10,
    startDaysFromToday: -3,
    endDaysFromToday: 12,
    permittedDays: [FRIDAY],
    permittedDeviceCount: 1,
    details: "הגבלת משך זמנית, עד לשיחת המשוב.",
  },
  {
    durationMinutes: null,
    startDaysFromToday: 14,
    endDaysFromToday: 21,
    permittedDays: [],
    permittedDeviceCount: 0,
    details: "",
  },
];

// כעשירית מהחניכים בלי הגבלות שהסתיימו (חלקם בלי הגבלות בכלל), לבדיקת מצב ריק
const WITHOUT_ENDED_HISTORY: Distribution = { every: 10, offset: 9 };
const MAX_REGULAR_ENDED_COUNT = 4;

// כל הגבלה שהסתיימה מוקדמת יותר מהקודמת, בלי חפיפה ביניהן או עם ההגבלות הפעילות
const LATEST_ENDED_DAYS_AGO = 15;
const DAYS_BETWEEN_ENDED_RESTRICTIONS = 20;
const ENDED_RESTRICTION_LENGTH_DAYS = 7;

function matchesDistribution(index: number, { every, offset }: Distribution): boolean {
  return index % every === offset;
}

function endedRestrictionCount(trainee: TraineeMockRecord, traineeIndex: number): number {
  const showcaseRank = showcaseRankOf(trainee);
  if (showcaseRank !== null) {
    return showcaseEndedRecordCount(showcaseRank);
  }
  if (matchesDistribution(traineeIndex, WITHOUT_ENDED_HISTORY)) {
    return 0;
  }
  return 1 + (traineeIndex % MAX_REGULAR_ENDED_COUNT);
}

/** order 0 = ההגבלה שהסתיימה הכי לאחרונה */
function endedRestrictionDates(order: number): RestrictionDates {
  const endDaysFromToday = -(LATEST_ENDED_DAYS_AGO + order * DAYS_BETWEEN_ENDED_RESTRICTIONS);
  return { startDaysFromToday: endDaysFromToday - ENDED_RESTRICTION_LENGTH_DAYS, endDaysFromToday };
}

// ── בניית הרשומות ──

interface RestrictionSeed {
  trainee: TraineeMockRecord;
  terms: RestrictionTerms;
  dates: RestrictionDates;
}

function seedsForTrainee(trainee: TraineeMockRecord, traineeIndex: number): RestrictionSeed[] {
  const currentSchedules = [
    ...CURRENT_RESTRICTION_SCHEDULES.filter((schedule) => matchesDistribution(traineeIndex, schedule.appliesTo)),
    ...(showcaseRankOf(trainee) !== null ? SHOWCASE_CURRENT_SCHEDULES : []),
  ];
  const currentSeeds = currentSchedules.map((schedule) => ({ trainee, terms: schedule, dates: schedule }));

  const endedSeeds = Array.from({ length: endedRestrictionCount(trainee, traineeIndex) }, (_, order) => ({
    trainee,
    terms: ENDED_RESTRICTION_VARIANTS[(traineeIndex + order) % ENDED_RESTRICTION_VARIANTS.length],
    dates: endedRestrictionDates(order),
  }));

  return [...currentSeeds, ...endedSeeds];
}

/** מזהי המכשירים של חלון ההיתר (E-8: הרשומה מחזיקה מזהים בלבד) - הראשונים מבין מכשירי הפנימייה */
function permittedDeviceIds(instituteId: number, count: number): number[] {
  return DEVICES_MOCK_DATA.filter((device) => device.idntInstitution === instituteId)
    .slice(0, count)
    .map((device) => device.idntDevice);
}

function buildRestrictionRecord(
  { trainee, terms, dates }: RestrictionSeed,
  id: number,
): StoredRecord<TraineeRestrictionRecordDto> {
  const dateStart = daysFromToday(dates.startDaysFromToday);
  const dateEnd = daysFromToday(dates.endDaysFromToday);
  const decision = buildDecisionApproval(id, terms.details);

  return {
    id,
    idntTrainee: trainee.idntTrainee,
    dateStart,
    dateEnd,
    numbDurationLimit: terms.durationMinutes,
    // בהגבלה לחניך אין שעות; השדות נשארים בחוזה המשותף
    timePermitStart: null,
    timePermitEnd: null,
    numbDayOfWeekList: terms.permittedDays,
    idntDeviceList: permittedDeviceIds(trainee.idntInstitution, terms.permittedDeviceCount),
    ...decision,
    ...buildAuditMetadata(dateEnd, dates.startDaysFromToday, decision.approver.id),
    isActive: true,
  };
}

const RESTRICTION_SEEDS = TRAINEES_MOCK_DATA.flatMap((trainee, index) => seedsForTrainee(trainee, index));

export const TRAINEE_RESTRICTIONS_MOCK_DATA: StoredRecord<TraineeRestrictionRecordDto>[] = RESTRICTION_SEEDS.map(
  (seed, index) => buildRestrictionRecord(seed, index + 1),
);

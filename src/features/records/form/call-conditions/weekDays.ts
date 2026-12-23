/*
 * ימי השבוע של חלון ההיתר, כפי שהם נשמרים ב-NUMB_DAY_OF_WEEK: 1 = ראשון עד 7 = שבת.
 * זו קבוצה סגורה וקבועה, ולכן היא קבועה בקוד ולא נשלפת מ-DECODE - כמו סוג ההגבלה והיקפה.
 * המספור חייב להיות זהה בקליינט, בבסיס הנתונים וב-job של סלקום (pending-decisions).
 */

export const WEEK_DAY = {
  sunday: 1,
  monday: 2,
  tuesday: 3,
  wednesday: 4,
  thursday: 5,
  friday: 6,
  saturday: 7,
} as const;

export type WeekDay = (typeof WEEK_DAY)[keyof typeof WEEK_DAY];

/** מראשון עד שבת - הסדר שבו הימים מוצגים, בבחירה ובתקציר */
export const WEEK_DAYS_IN_ORDER: readonly WeekDay[] = [
  WEEK_DAY.sunday,
  WEEK_DAY.monday,
  WEEK_DAY.tuesday,
  WEEK_DAY.wednesday,
  WEEK_DAY.thursday,
  WEEK_DAY.friday,
  WEEK_DAY.saturday,
];

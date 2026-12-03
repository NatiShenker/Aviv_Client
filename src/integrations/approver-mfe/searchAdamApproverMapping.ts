import type { ApproverRef } from "@/types/common.schema";

/*
 * המיפוי מהתוצאה של הפקד הארגוני לחיפוש אדם (IpsSearchAdam מ-@ips/search-adam) לגורם המאשר של הטופס.
 * מהתוצאה נקרא רק data, ומתוכו שלושה מפתחות: מזהה העובד ושני חלקי השם.
 * לשרת נשלח המזהה בלבד (idntUserApproval). השם מורכב כאן רק לתצוגה עד השמירה, באותו אופן שהשרת מרכיב אותו
 * בשליפה (TEXT_FIRST_NAME + ' ' + TEXT_LAST_NAME מטבלת העובדים, C-8), כדי שהתצוגה לפני השמירה ואחריה תהיה זהה
 */

/** שמות השדות ב-data של תוצאת הפקד (הוחלט 2026-11-14) */
const SEARCH_ADAM_FIELDS = {
  firstName: "textFirstName",
  lastName: "textLastName",
  employeeId: "empId",
} as const;

const FULL_NAME_SEPARATOR = " ";
const DIGITS_ONLY_PATTERN = /^\d+$/;

/** החלק מתוצאת הפקד (PersonResult) שהמיפוי קורא. הטיפוס המלא מגיע עם החבילה */
export interface SearchAdamPersonResult {
  data: Record<string, unknown>;
}

/**
 * הגורם המאשר שנבחר בפקד, או null כשאין מזהה עובד תקין, כי בלעדיו אין מה לשלוח לשרת.
 * שם חסר לא דוחה את הבחירה: כמו בשליפה (C-8), fullName ריק. התפקיד לא נמצא בשדות הפקד ולכן לא ממופה
 */
export function toApproverRef(person: SearchAdamPersonResult): ApproverRef | null {
  const id = readEmployeeId(person.data);
  if (id === null) {
    return null;
  }

  return { id, fullName: readFullName(person.data) };
}

// הפקד מחזיר את מזהה העובד כמחרוזת, והשרת מצפה למספר (IDNT_USER_APPROVAL)
function readEmployeeId(data: Record<string, unknown>): number | null {
  const value = data[SEARCH_ADAM_FIELDS.employeeId];
  if (typeof value !== "string") {
    return null;
  }
  const digits = value.trim();
  return DIGITS_ONLY_PATTERN.test(digits) ? Number(digits) : null;
}

function readFullName(data: Record<string, unknown>): string {
  const firstName = readText(data, SEARCH_ADAM_FIELDS.firstName);
  const lastName = readText(data, SEARCH_ADAM_FIELDS.lastName);
  return [firstName, lastName].filter((part) => part !== "").join(FULL_NAME_SEPARATOR);
}

function readText(data: Record<string, unknown>, field: string): string {
  const value = data[field];
  return typeof value === "string" ? value.trim() : "";
}

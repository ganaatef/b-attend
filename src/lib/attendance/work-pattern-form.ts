/**
 * Reading an employee's work pattern from a submitted form (shared by the
 * create-employee form and the profile's work rules card). Pure.
 */

import { serializeWeekendDays } from "@/lib/weekdays";
import { MAX_DAILY_WORK_MINUTES } from "./work-rules";

export type WorkPatternFormResult =
  | { ok: true; dailyWorkMinutes: number | null; weeklyDaysOff: string | null }
  | { ok: false; error: "INVALID_DAILY_HOURS" };

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * - dailyWorkHours / dailyWorkExtraMinutes: both empty = follow the shift policy.
 * - weeklyDaysOffMode: "POLICY" (follow the shift policy) or "CUSTOM", with the
 *   picked days in weeklyDaysOff ("" = no fixed day off).
 */
export function parseWorkPatternForm(formData: FormData, maxMinutes: number = MAX_DAILY_WORK_MINUTES): WorkPatternFormResult {
  const hoursRaw = field(formData, "dailyWorkHours");
  const minutesRaw = field(formData, "dailyWorkExtraMinutes");
  let dailyWorkMinutes: number | null = null;
  if (hoursRaw !== "" || minutesRaw !== "") {
    const hours = hoursRaw === "" ? 0 : Number(hoursRaw);
    const minutes = minutesRaw === "" ? 0 : Number(minutesRaw);
    if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || minutes < 0 || minutes > 59) {
      return { ok: false, error: "INVALID_DAILY_HOURS" };
    }
    dailyWorkMinutes = hours * 60 + minutes;
    if (dailyWorkMinutes < 30 || dailyWorkMinutes > maxMinutes) return { ok: false, error: "INVALID_DAILY_HOURS" };
  }
  const mode = field(formData, "weeklyDaysOffMode");
  const weeklyDaysOff = mode === "CUSTOM" ? serializeWeekendDays(field(formData, "weeklyDaysOff").split(",")) : null;
  return { ok: true, dailyWorkMinutes, weeklyDaysOff };
}

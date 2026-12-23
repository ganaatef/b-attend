/**
 * Pure work-pattern rules (no database): which days are an employee's days
 * off, how a calendar date is classified (working day, weekly day off, public
 * holiday), the daily working-minutes target, and whether an employee may
 * clock in on a day with no schedule.
 *
 * Precedence for weekly days off: the employee's own `weeklyDaysOff` when set
 * (including "" for "no fixed day off"), else the default shift policy's
 * `weekendDays`, else none.
 */

import { WEEKDAY_NUMBERS, parseWeekendDays, type WeekdayCode } from "@/lib/weekdays";
import { weekdayOfYmd } from "@/lib/time/tenant-time";

export type DayType = "WORKDAY" | "DAY_OFF" | "HOLIDAY";

export interface EmployeeWorkPattern {
  /** The employee's own days off; null = inherit from the shift policy. */
  weeklyDaysOff: string | null;
  /** The employee's own daily target in minutes; null = inherit. */
  dailyWorkMinutes: number | null;
}

export interface PolicyWorkPattern {
  weekendDays: string | null;
  overtimeStartsAfterMinutes: number;
}

/** Longest daily target when the company has not set its own (CompanySettings.maxShiftMinutes). */
export const MAX_DAILY_WORK_MINUTES = 16 * 60;

/** The weekly days off that apply to an employee: employee > policy > none. */
export function resolveWeeklyDaysOff(
  employee: Pick<EmployeeWorkPattern, "weeklyDaysOff"> | null | undefined,
  policy: Pick<PolicyWorkPattern, "weekendDays"> | null | undefined,
): WeekdayCode[] {
  if (employee && employee.weeklyDaysOff !== null && employee.weeklyDaysOff !== undefined) {
    return parseWeekendDays(employee.weeklyDaysOff);
  }
  return parseWeekendDays(policy?.weekendDays ?? null);
}

/** True when the employee set their own days off (so they override any policy or form). */
export function hasOwnDaysOff(employee: Pick<EmployeeWorkPattern, "weeklyDaysOff"> | null | undefined): boolean {
  return !!employee && employee.weeklyDaysOff !== null && employee.weeklyDaysOff !== undefined;
}

/** True when the tenant calendar date `ymd` falls on one of `daysOff`. */
export function isWeeklyDayOff(ymd: string, daysOff: readonly WeekdayCode[]): boolean {
  const weekday = weekdayOfYmd(ymd);
  return daysOff.some((day) => WEEKDAY_NUMBERS[day] === weekday);
}

/**
 * Classify a tenant calendar date for one employee. A public holiday wins over
 * a weekly day off (both mean "no work expected", but working on a holiday is
 * paid at the holiday rate).
 */
export function classifyDay(input: {
  ymd: string;
  daysOff: readonly WeekdayCode[];
  holidayYmds: ReadonlySet<string> | readonly string[];
}): DayType {
  const holidays = input.holidayYmds instanceof Set ? input.holidayYmds : new Set(input.holidayYmds as readonly string[]);
  if (holidays.has(input.ymd)) return "HOLIDAY";
  if (isWeeklyDayOff(input.ymd, input.daysOff)) return "DAY_OFF";
  return "WORKDAY";
}

/** Working minutes expected per day before overtime starts: employee > policy > the company's setting (8 hours). */
export function dailyTargetMinutes(
  employee: Pick<EmployeeWorkPattern, "dailyWorkMinutes"> | null | undefined,
  policy: Pick<PolicyWorkPattern, "overtimeStartsAfterMinutes"> | null | undefined,
  companyDefault: number = 8 * 60,
): number {
  const own = employee?.dailyWorkMinutes;
  if (typeof own === "number" && Number.isFinite(own) && own > 0) return Math.round(own);
  return policy?.overtimeStartsAfterMinutes ?? companyDefault;
}

/**
 * Extra minutes on one day that count as overtime under the company's
 * minimum: shorter extra time (e.g. 10 minutes when the minimum is 30) is not
 * overtime at all; at or above the minimum, all of it counts.
 */
export function overtimeAfterMinimum(extraMinutes: number, minimumMinutes: number): number {
  if (!Number.isFinite(extraMinutes) || extraMinutes <= 0) return 0;
  const min = Math.max(0, minimumMinutes || 0);
  return extraMinutes >= min ? Math.round(extraMinutes) : 0;
}

export type NoScheduleDecision =
  /** A schedule exists: the normal shift rules apply. */
  | "SCHEDULED"
  /** No schedule, but the day is a day off or a holiday and the employee may still come in. */
  | "REST_DAY_WORK"
  | "HOLIDAY_WORK"
  /** No schedule on a working day, but the company/policy allows unscheduled punches. */
  | "UNSCHEDULED_ALLOWED"
  /** Refused: no schedule (the clock route answers NO_SCHEDULE). */
  | "NO_SCHEDULE";

/**
 * Whether a punch may be recorded on a day with or without a schedule.
 * On a day off or holiday with no schedule the employee may clock in when
 * `allowClockOnDaysOff` is on (their department's setting); otherwise the
 * existing "allow clock-in without a schedule" switches decide, as before.
 */
export function decideUnscheduledPunch(input: {
  hasSchedule: boolean;
  dayType: DayType;
  allowClockOnDaysOff: boolean;
  allowNoScheduleClockIn: boolean;
}): NoScheduleDecision {
  if (input.hasSchedule) return "SCHEDULED";
  if (input.dayType !== "WORKDAY" && input.allowClockOnDaysOff) {
    return input.dayType === "HOLIDAY" ? "HOLIDAY_WORK" : "REST_DAY_WORK";
  }
  if (input.allowNoScheduleClockIn) return "UNSCHEDULED_ALLOWED";
  return "NO_SCHEDULE";
}

/** Hours and minutes of a minute count, for forms ("8h 30m" -> {8, 30}). */
export function splitMinutes(total: number | null | undefined): { hours: number; minutes: number } | null {
  if (total === null || total === undefined || !Number.isFinite(total)) return null;
  return { hours: Math.floor(total / 60), minutes: Math.round(total % 60) };
}

/**
 * The day type used for attendance on one date.
 * - A public holiday is always HOLIDAY.
 * - With a schedule, only the employee's *own* days off make the day a day off:
 *   a shift planned on a policy weekend day was planned on purpose (bulk
 *   generation already skips the policy days), so a no-show there is absence.
 * - Without a schedule, the resolved days off apply (employee > policy).
 */
export function effectiveDayType(input: {
  ymd: string;
  hasSchedule: boolean;
  employee: Pick<EmployeeWorkPattern, "weeklyDaysOff"> | null | undefined;
  policy: Pick<PolicyWorkPattern, "weekendDays"> | null | undefined;
  holidayYmds: ReadonlySet<string> | readonly string[];
}): DayType {
  const daysOff = input.hasSchedule
    ? (hasOwnDaysOff(input.employee) ? parseWeekendDays(input.employee!.weeklyDaysOff) : [])
    : resolveWeeklyDaysOff(input.employee, input.policy);
  return classifyDay({ ymd: input.ymd, daysOff, holidayYmds: input.holidayYmds });
}

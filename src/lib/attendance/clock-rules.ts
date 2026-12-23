/**
 * Pure clock sequence rules (no database), shared by the web, kiosk and
 * mobile clock paths. Tolerances live in SHIFT_WINDOW.
 */

import { SHIFT_WINDOW, addDaysYmd, normalizeDayKey, tenantDayKey, zonedDateTime } from "@/lib/time/tenant-time";

export interface OpenClockInInput {
  lastPunch: { type: string; timestamp: Date } | null;
  /** The schedule the last punch was stamped with, if any. */
  lastPunchSchedule: { expectedStart: Date | null; expectedEnd: Date | null } | null;
  now: Date;
  /** The company's longest shift; how long an unscheduled clock-in stays open. */
  maxShiftMinutes?: number;
}

/**
 * Is the employee still on the clock? True when the last non-rejected punch is
 * a clock-in from the last 24 hours that is still inside its shift's punch
 * window (expectedEnd + 6h) when it had a timed schedule, or no older than
 * UNSCHEDULED_MAX_SHIFT_MINUTES without one. A forgotten clock-out from an
 * earlier shift then doesn't block the next clock-in.
 */
export function hasCurrentOpenClockIn({ lastPunch, lastPunchSchedule, now, maxShiftMinutes = SHIFT_WINDOW.UNSCHEDULED_MAX_SHIFT_MINUTES }: OpenClockInInput): boolean {
  if (!lastPunch || lastPunch.type !== "CLOCK_IN") return false;
  const age = now.getTime() - lastPunch.timestamp.getTime();
  if (age > SHIFT_WINDOW.OPEN_CLOCK_IN_LOOKBACK_MINUTES * 60_000) return false;
  // Clocked in after the shift ended: open like any unscheduled clock-in.
  if (lastPunchSchedule?.expectedEnd && lastPunch.timestamp < lastPunchSchedule.expectedEnd) {
    return now.getTime() <= lastPunchSchedule.expectedEnd.getTime() + SHIFT_WINDOW.LATE_CLOCK_OUT_MINUTES * 60_000;
  }
  return age <= maxShiftMinutes * 60_000;
}

/**
 * True when a clock-out can pair with the last punch: a clock-in from the last
 * 24 hours, or from the last UNSCHEDULED_MAX_SHIFT_MINUTES when it had no
 * timed shift (pass the last punch's schedule).
 */
export function canPairClockOut(
  lastPunch: { type: string; timestamp: Date } | null,
  now: Date,
  lastPunchSchedule?: { expectedEnd: Date | null } | null,
  maxShiftMinutes: number = SHIFT_WINDOW.UNSCHEDULED_MAX_SHIFT_MINUTES,
): boolean {
  if (!lastPunch || lastPunch.type !== "CLOCK_IN") return false;
  const age = now.getTime() - lastPunch.timestamp.getTime();
  if (age > SHIFT_WINDOW.OPEN_CLOCK_IN_LOOKBACK_MINUTES * 60_000) return false;
  if (!lastPunchSchedule?.expectedEnd) return age <= maxShiftMinutes * 60_000;
  return true;
}

interface PunchTargetInput<S extends { date: Date }> {
  type: "CLOCK_IN" | "CLOCK_OUT";
  now: Date;
  timeZone: string;
  /** Tenant today as a day key, and its schedule if any. */
  todayKey: Date;
  todaySchedule: S | null;
  /** The schedule whose punch window contains now (see pickScheduleForInstant). */
  currentSchedule: S | null;
  /** The last non-rejected punch and the schedule it was stamped with. */
  lastPunch: { type: string; timestamp: Date } | null;
  lastPunchSchedule: S | null;
  maxShiftMinutes?: number;
}

/**
 * The attendance day and schedule a punch attaches to. A clock-out that pairs
 * with an open clock-in joins that clock-in's day (its schedule's date, or the
 * tenant date it was made on); anything else joins the shift in progress, or
 * the tenant's today.
 */
export function punchTarget<S extends { date: Date; expectedEnd?: Date | null }>(input: PunchTargetInput<S>): { dayKey: Date; schedule: S | null } {
  const { type, now, timeZone, todayKey, todaySchedule, currentSchedule, lastPunch, lastPunchSchedule, maxShiftMinutes } = input;
  if (type === "CLOCK_OUT" && lastPunch && canPairClockOut(lastPunch, now, lastPunchSchedule ? { expectedEnd: lastPunchSchedule.expectedEnd ?? null } : null, maxShiftMinutes)) {
    if (lastPunchSchedule) return { dayKey: normalizeDayKey(lastPunchSchedule.date), schedule: lastPunchSchedule };
    return { dayKey: tenantDayKey(lastPunch.timestamp, timeZone), schedule: null };
  }
  if (currentSchedule) return { dayKey: normalizeDayKey(currentSchedule.date), schedule: currentSchedule };
  return { dayKey: todayKey, schedule: todaySchedule };
}

/**
 * The instant of a manually requested punch: `hm` on the tenant date `ymd`.
 * A clock-out at or before `reference` (the shift's expectedStart, or the
 * day's clock-in) is on the next tenant date, so "06:00" closes a 22:00 night
 * shift the following morning.
 */
export function manualPunchInstant(params: {
  type: "CLOCK_IN" | "CLOCK_OUT";
  ymd: string;
  hm: string;
  timeZone: string;
  reference?: Date | null;
}): Date {
  const { type, ymd, hm, timeZone, reference } = params;
  const sameDay = zonedDateTime(ymd, hm, timeZone);
  if (type === "CLOCK_OUT" && reference && sameDay.getTime() <= reference.getTime()) {
    return zonedDateTime(addDaysYmd(ymd, 1), hm, timeZone);
  }
  return sameDay;
}

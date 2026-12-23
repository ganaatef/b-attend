/**
 * Which attendance day and schedule a punch belongs to.
 *
 * The rules (tolerances live in SHIFT_WINDOW, src/lib/time/tenant-time.ts):
 * - A clock-in belongs to the schedule whose punch window
 *   (expectedStart - 4h … expectedEnd + 6h) contains the instant, looking at
 *   the tenant's yesterday, today and tomorrow; otherwise to the tenant's today.
 * - A clock-out pairs with the employee's last open clock-in from the last
 *   24 hours and joins that clock-in's attendance day, so a 22:00–06:00 night
 *   shift clocks out at 06:00 onto the day it started.
 */

import type { Punch, Schedule, ShiftPolicy } from "@prisma/client";
import { db } from "@/lib/db";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { hasCurrentOpenClockIn, punchTarget } from "./clock-rules";
import {
  SHIFT_WINDOW,
  addDaysYmd,
  dayKeyFromYmd,
  normalizeDayKey,
  pickScheduleForInstant,
  tenantYmd,
} from "@/lib/time/tenant-time";

export { canPairClockOut, hasCurrentOpenClockIn, punchTarget } from "./clock-rules";

export type ScheduleWithPolicy = Schedule & { shiftPolicy: ShiftPolicy | null };

export interface ClockContext {
  /** The company's longest shift, in minutes. */
  maxShiftMinutes: number;
  timeZone: string;
  now: Date;
  /** Tenant "today" as a day key. */
  todayKey: Date;
  /** The schedule for today's key, whether or not its window contains now. */
  todaySchedule: ScheduleWithPolicy | null;
  /** The schedule whose window contains now (clock-in), if any. */
  currentSchedule: ScheduleWithPolicy | null;
  /** The last non-rejected punch in the last 24 hours. */
  lastPunch: Punch | null;
  /** The schedule the last punch was stamped with. */
  lastPunchSchedule: ScheduleWithPolicy | null;
  /** The employee is on the clock (see hasCurrentOpenClockIn). */
  onTheClock: boolean;
  /** What a punch of each type would attach to. */
  forType(type: "CLOCK_IN" | "CLOCK_OUT"): { dayKey: Date; schedule: ScheduleWithPolicy | null };
}

/** Load what's needed to decide where a punch at `now` goes. */
export async function resolveClockContext(params: {
  companyId: string;
  employeeId: string;
  now?: Date;
  timeZone?: string;
}): Promise<ClockContext> {
  const { companyId, employeeId } = params;
  const now = params.now ?? new Date();
  const timeZone = params.timeZone ?? await getCompanyTimeZone(companyId);
  const todayYmd = tenantYmd(now, timeZone);
  const todayKey = dayKeyFromYmd(todayYmd);
  const lookback = new Date(now.getTime() - SHIFT_WINDOW.OPEN_CLOCK_IN_LOOKBACK_MINUTES * 60_000);

  const [settings, schedules, lastPunch] = await Promise.all([
    db.companySettings.findUnique({ where: { companyId }, select: { maxShiftMinutes: true } }),
    db.schedule.findMany({
      where: {
        companyId,
        employeeId,
        date: { gte: dayKeyFromYmd(addDaysYmd(todayYmd, -1)), lte: dayKeyFromYmd(addDaysYmd(todayYmd, 1)) },
      },
      include: { shiftPolicy: true },
    }),
    db.punch.findFirst({
      where: { companyId, employeeId, status: { not: "REJECTED" }, timestamp: { gte: lookback, lte: now } },
      orderBy: { timestamp: "desc" },
    }),
  ]);

  const maxShiftMinutes = settings?.maxShiftMinutes ?? SHIFT_WINDOW.UNSCHEDULED_MAX_SHIFT_MINUTES;
  const todaySchedule = schedules.find((s) => normalizeDayKey(s.date).getTime() === todayKey.getTime()) ?? null;
  const currentSchedule = pickScheduleForInstant(schedules, now);

  let lastPunchSchedule: ScheduleWithPolicy | null = null;
  if (lastPunch?.scheduleId) {
    lastPunchSchedule = schedules.find((s) => s.id === lastPunch.scheduleId)
      ?? await db.schedule.findFirst({ where: { id: lastPunch.scheduleId, companyId }, include: { shiftPolicy: true } });
  }

  const onTheClock = hasCurrentOpenClockIn({ lastPunch, lastPunchSchedule, now, maxShiftMinutes });

  return {
    timeZone,
    now,
    todayKey,
    todaySchedule,
    currentSchedule,
    lastPunch,
    lastPunchSchedule,
    onTheClock,
    maxShiftMinutes,
    forType(type) {
      return punchTarget({ type, now, timeZone, todayKey, todaySchedule, currentSchedule, lastPunch, lastPunchSchedule, maxShiftMinutes });
    },
  };
}

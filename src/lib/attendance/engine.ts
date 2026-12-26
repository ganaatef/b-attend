/**
 * TeamLano attendance engine + geofence helpers.
 *
 * Haversine distance: meters between two lat/long points.
 * recalculateAttendanceDay: load employee + schedule + the punches of that shift
 *   (or tenant day), compute metrics (./metrics), upsert AttendanceDay.
 * markAbsentForPastScheduledDays: find scheduled shifts that ended with no clock-in → mark ABSENT.
 */

import { db } from "@/lib/db";
import type { AttendanceDayStatus, Prisma } from "@prisma/client";
import { computeAttendanceMetrics } from "./metrics";
import {
  DEFAULT_TENANT_TIME_ZONE,
  SHIFT_WINDOW,
  addDaysYmd,
  dayKeyFromYmd,
  normalizeDayKey,
  resolveTimeZone,
  shiftPunchWindow,
  tenantDayBounds,
  tenantYmd,
  ymdFromDayKey,
} from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { dailyTargetMinutes, effectiveDayType, hasOwnDaysOff, isWeeklyDayOff } from "./work-rules";
import { parseWeekendDays } from "@/lib/weekdays";
import { loadHolidayYmds, loadHolidayYmdsByCompany } from "./holidays";
import { unscheduledAbsences } from "./unscheduled-absence";
import { eachLimit } from "@/lib/each-limit";
import { syncAutoOvertimeRequest } from "./overtime-requests";

export { haversineMeters, isInsideGeofence } from "./geo";

interface RecalcOptions {
  employeeId: string;
  /** The attendance day key (UTC midnight of the tenant's calendar date). */
  date: Date;
  /** The tenant's zone; looked up from CompanySettings when omitted. */
  timeZone?: string;
  /** Old days being imported: do not alert managers about each overtime found. */
  quiet?: boolean;
}

type AttendanceClient = Prisma.TransactionClient | typeof db;

type PunchRow = { type: string; status: string; timestamp: Date; insideGeofence: boolean | null; scheduleId: string | null; missionId: string | null };

/**
 * Punches that belong to one attendance day. With a timed schedule: punches
 * stamped with that schedule, plus unstamped punches inside the shift window
 * (expectedStart - 4h … expectedEnd + 6h), so a night shift's 06:00 clock-out
 * counts towards the day it started. Without one: unstamped punches in the
 * tenant's local day, plus the clock-out that closes a clock-in left open at
 * the end of that day.
 */
async function loadDayPunches(params: DayPunchesInput, client: AttendanceClient): Promise<PunchRow[]> {
  const punches = await readDayPunches(params, client);
  const first = punches.find((p) => p.status !== "REJECTED");
  if (first?.type !== "CLOCK_OUT" || first.scheduleId) return punches;
  // The morning clock-out of last night's work belongs to the day it started.
  const before = await client.punch.findFirst({
    where: { employeeId: params.employeeId, status: { not: "REJECTED" }, timestamp: { lt: first.timestamp, gte: new Date(first.timestamp.getTime() - params.maxShiftMinutes * 60_000) } },
    orderBy: { timestamp: "desc" }, select: { type: true, timestamp: true },
  });
  return before?.type === "CLOCK_IN" && !punches.some((p) => p.timestamp.getTime() === before.timestamp.getTime()) ? punches.filter((p) => p !== first) : punches;
}

interface DayPunchesInput {
  companyId: string;
  employeeId: string;
  schedule: { id: string; expectedStart: Date | null; expectedEnd: Date | null } | null;
  bounds: { start: Date; end: Date };
  /** The company's longest shift. */
  maxShiftMinutes: number;
}

async function inAnotherShift(companyId: string, employeeId: string, scheduleId: string, at: Date, client: AttendanceClient): Promise<boolean> {
  const day = 86_400_000;
  const near = await client.schedule.findMany({ where: { companyId, employeeId, id: { not: scheduleId }, expectedStart: { gte: new Date(at.getTime() - 2 * day), lte: new Date(at.getTime() + day) }, expectedEnd: { not: null } }, select: { expectedStart: true, expectedEnd: true } });
  return near.some((s) => { const w = shiftPunchWindow(s.expectedStart!, s.expectedEnd!); return at >= w.from && at <= w.to; });
}

async function readDayPunches(params: DayPunchesInput, client: AttendanceClient): Promise<PunchRow[]> {
  const { employeeId, schedule, bounds, maxShiftMinutes } = params;
  const select = { type: true, status: true, timestamp: true, insideGeofence: true, scheduleId: true, missionId: true } as const;
  if (schedule?.expectedStart && schedule.expectedEnd) {
    const { from, to } = shiftPunchWindow(schedule.expectedStart, schedule.expectedEnd);
    const inShift: PunchRow[] = await client.punch.findMany({
      where: {
        employeeId,
        OR: [
          { scheduleId: schedule.id },
          { scheduleId: null, timestamp: { gte: from, lte: to } },
        ],
      },
      select,
      orderBy: { timestamp: "asc" },
    });
    const last = [...inShift].reverse().find((p) => p.status !== "REJECTED");
    if (last?.type === "CLOCK_IN" && !last.scheduleId) {
      // Started inside the window and finished after it, with no shift at the time.
      const next = await client.punch.findFirst({ where: { employeeId, scheduleId: null, status: { not: "REJECTED" }, timestamp: { gt: last.timestamp, lte: new Date(last.timestamp.getTime() + maxShiftMinutes * 60_000) } }, select, orderBy: { timestamp: "asc" } });
      if (next?.type === "CLOCK_OUT") inShift.push(next);
    }
    if (last && inShift.some((p) => p.type === "CLOCK_IN" && p.status !== "REJECTED")) return inShift;
    // Nobody clocked in for the shift. If the day was already worked at another
    // time, before the shift was added to it, that work still counts.
    const other = await readDayPunches({ ...params, schedule: null }, client);
    const own = other.some((p) => p.type === "CLOCK_IN" && p.status !== "REJECTED" && (p.timestamp < from || p.timestamp > to)) && !(await inAnotherShift(params.companyId, employeeId, schedule.id, other[0].timestamp, client));
    return own ? other : inShift;
  }

  const punches: PunchRow[] = await client.punch.findMany({
    where: {
      employeeId,
      timestamp: { gte: bounds.start, lt: bounds.end },
      ...(schedule ? { OR: [{ scheduleId: schedule.id }, { scheduleId: null }] } : { scheduleId: null }),
    },
    select,
    orderBy: { timestamp: "asc" },
  });
  const lastActive = [...punches].reverse().find((p) => p.status !== "REJECTED");
  if (lastActive?.type === "CLOCK_IN") {
    const closing = await client.punch.findFirst({
      where: {
        employeeId,
        type: "CLOCK_OUT",
        status: { not: "REJECTED" },
        scheduleId: schedule ? schedule.id : null,
        timestamp: {
          gte: bounds.end,
          // Without a timed shift a clock-in stays open for the company's longest shift at most.
          lte: new Date(lastActive.timestamp.getTime() + (schedule?.expectedEnd ? SHIFT_WINDOW.OPEN_CLOCK_IN_LOOKBACK_MINUTES : maxShiftMinutes) * 60_000),
        },
      },
      select,
      orderBy: { timestamp: "asc" },
    });
    if (closing) punches.push(closing);
  }
  return punches;
}

/** A working day with no shift and no punches: on leave, absent, or nothing expected. */
async function emptyDay(employee: { id: string; companyId: string }, dayKey: Date, ymd: string, dayEnd: Date, client: AttendanceClient): Promise<"LEAVE" | "ABSENT" | "OFF"> {
  const leave = await client.leaveRequest.findFirst({ where: { companyId: employee.companyId, employeeId: employee.id, status: "APPROVED", startDate: { lte: dayKey }, endDate: { gte: dayKey } }, select: { id: true } });
  if (leave) return "LEAVE";
  if (dayEnd >= new Date()) return "OFF";
  return (await unscheduledAbsences(employee.companyId, ymd, ymd, employee.id, client)).length > 0 ? "ABSENT" : "OFF";
}

export async function recalculateAttendanceDay({ employeeId, date, timeZone, quiet }: RecalcOptions, client: AttendanceClient = db) {
  const employee = await client.employee.findUnique({
    where: { id: employeeId },
    include: { branch: true, defaultShiftPolicy: { select: { weekendDays: true, overtimeStartsAfterMinutes: true } } },
  });
  if (!employee) throw new Error("Employee not found");

  const tz = timeZone ?? await getCompanyTimeZone(employee.companyId);
  const dayKey = normalizeDayKey(date);
  const ymd = ymdFromDayKey(dayKey);
  const bounds = tenantDayBounds(ymd, tz);

  const [schedule, settings, holidayYmds] = await Promise.all([
    client.schedule.findUnique({
      where: { companyId_employeeId_date: { companyId: employee.companyId, employeeId, date: dayKey } },
      include: { shiftPolicy: true },
    }),
    client.companySettings.findUnique({ where: { companyId: employee.companyId }, select: { requireApprovalOvertime: true, defaultOvertimeThresholdMinutes: true, maxShiftMinutes: true } }),
    loadHolidayYmds(employee.companyId, ymd, ymd, client),
  ]);

  const punches = await loadDayPunches({ companyId: employee.companyId, employeeId, schedule, bounds, maxShiftMinutes: settings?.maxShiftMinutes ?? SHIFT_WINDOW.UNSCHEDULED_MAX_SHIFT_MINUTES }, client);

  const dayType = effectiveDayType({
    ymd,
    hasSchedule: !!schedule,
    employee,
    policy: schedule?.shiftPolicy ?? employee.defaultShiftPolicy,
    holidayYmds,
  });

  const emptyDayStatus = schedule || punches.length > 0 || dayType !== "WORKDAY" ? undefined : await emptyDay(employee, dayKey, ymd, bounds.end, client);
  const metrics = computeAttendanceMetrics({
    schedule,
    punches,
    now: new Date(),
    absentAfter: schedule?.expectedEnd ?? bounds.end,
    dayType,
    dailyTargetMinutes: dailyTargetMinutes(employee, schedule?.shiftPolicy ?? employee.defaultShiftPolicy, settings?.defaultOvertimeThresholdMinutes),
    overtimeApprovalRequired: settings?.requireApprovalOvertime ?? true,
    emptyDayStatus,
  });

  const existing = await client.attendanceDay.findUnique({
    where: { companyId_employeeId_date: { companyId: employee.companyId, employeeId, date: dayKey } },
  });

  const data = {
    companyId: employee.companyId,
    employeeId,
    branchId: schedule?.branchId ?? employee.branchId,
    scheduleId: schedule?.id ?? null,
    date: dayKey,
    scheduledStart: schedule?.expectedStart ?? null,
    scheduledEnd: schedule?.expectedEnd ?? null,
    actualClockIn: metrics.actualClockIn,
    actualClockOut: metrics.actualClockOut,
    lateMinutes: metrics.lateMinutes,
    earlyLeaveMinutes: metrics.earlyLeaveMinutes,
    breakMinutes: metrics.breakMinutes,
    workedMinutes: metrics.workedMinutes,
    overtimeMinutes: metrics.overtimeMinutes,
    status: metrics.status as AttendanceDayStatus,
    exceptionFlags: metrics.exceptionFlags.length > 0 ? JSON.stringify(metrics.exceptionFlags) : null,
    requiresApproval: metrics.requiresApproval,
  };

  const saved = existing
    ? await client.attendanceDay.update({ where: { id: existing.id }, data: { ...data, ...(metrics.status === "ABSENT" ? {} : { absenceKind: null }) } })
    : await client.attendanceDay.create({ data });

  // Companies with automatic overtime requests: open (once) or refresh the
  // shift's request. Never blocks attendance if it fails.
  // Transactional callers sync overtime only after the attendance commit.
  if (client === db) try {
    await syncAutoOvertimeRequest(saved, { quiet });
  } catch (error) {
    console.error("[attendance] overtime request sync failed", error);
  }
  return saved;
}

/**
 * Mark scheduled shifts that have ended with no clock-in as ABSENT.
 *
 * Looks at schedule keys from (tenant today - daysBack - 1) to tenant today,
 * and only at shifts whose end has passed, so a night shift that ends this
 * morning is covered by an early-morning run the next day too.
 */
export async function markAbsentForPastScheduledDays(opts: { companyId?: string; daysBack?: number; /** Only shifts after this date. */ after?: string } = {}) {
  const { companyId, daysBack = 1 } = opts;
  const now = new Date();

  // Day keys are tenant dates; compute the range per zone in use.
  const settingsRows = await db.companySettings.findMany({
    where: companyId ? { companyId } : {},
    select: { companyId: true, timezone: true },
  });
  const zoneByCompany = new Map(settingsRows.map((r) => [r.companyId, resolveTimeZone(r.timezone)]));
  const zoneOf = (id: string) => zoneByCompany.get(id) ?? DEFAULT_TENANT_TIME_ZONE;

  // A UTC key range wide enough for every zone (UTC-12 … UTC+14); filtered per company below.
  const utcToday = tenantYmd(now, "UTC");
  const rangeStart = dayKeyFromYmd(addDaysYmd(utcToday, -(daysBack + 2)));
  const rangeEnd = dayKeyFromYmd(addDaysYmd(utcToday, 1));

  const where: Prisma.ScheduleWhereInput = {
    date: { gte: rangeStart, lte: rangeEnd },
    status: "SCHEDULED",
    employee: { attendanceExempt: false },
  };
  if (companyId) where.companyId = companyId;

  const candidates = await db.schedule.findMany({
    where,
    include: { employee: { select: { weeklyDaysOff: true } } },
  });
  const inWindow = candidates.filter((s) => {
    const tz = zoneOf(s.companyId);
    const todayYmd = tenantYmd(now, tz);
    const ymd = ymdFromDayKey(s.date);
    if (opts.after && ymd <= opts.after) return false;
    if (ymd < addDaysYmd(todayYmd, -(daysBack + 1)) || ymd > todayYmd) return false;
    const shiftOver = s.expectedEnd ?? tenantDayBounds(ymd, tz).end;
    return shiftOver < now;
  });
  if (inWindow.length === 0) return { marked: 0 };

  // Nobody is absent on a public holiday or on their own weekly day off.
  const ymds = inWindow.map((s) => ymdFromDayKey(s.date)).sort();
  const holidaysByCompany = await loadHolidayYmdsByCompany(
    [...new Set(inWindow.map((s) => s.companyId))],
    ymds[0],
    ymds[ymds.length - 1],
  );
  const schedules = inWindow.filter((s) => {
    const ymd = ymdFromDayKey(s.date);
    if (holidaysByCompany.get(s.companyId)?.has(ymd)) return false;
    if (hasOwnDaysOff(s.employee) && isWeeklyDayOff(ymd, parseWeekendDays(s.employee.weeklyDaysOff))) return false;
    return true;
  });
  if (schedules.length === 0) return { marked: 0 };

  // Batch-load existing attendance days and punches for the affected range.
  const scheduleEmployeeIds = [...new Set(schedules.map((s) => s.employeeId))];
  const windows = schedules.map((s) => {
    if (s.expectedStart && s.expectedEnd) return shiftPunchWindow(s.expectedStart, s.expectedEnd);
    const b = tenantDayBounds(ymdFromDayKey(s.date), zoneOf(s.companyId));
    return { from: b.start, to: b.end };
  });
  const earliest = new Date(Math.min(...windows.map((w) => w.from.getTime())));
  const keys = schedules.map((s) => s.date);
  const [existingAttendanceDays, punches] = await Promise.all([
    db.attendanceDay.findMany({
      where: {
        companyId: companyId ?? undefined,
        employeeId: { in: scheduleEmployeeIds },
        date: { in: keys },
      },
      select: { employeeId: true, date: true },
    }),
    db.punch.findMany({
      where: {
        employeeId: { in: scheduleEmployeeIds },
        timestamp: { gte: earliest, lte: now },
      },
      select: { employeeId: true, timestamp: true, scheduleId: true },
    }),
  ]);

  const attendanceKeySet = new Set(
    existingAttendanceDays.map((a) => `${a.employeeId}:${a.date.toISOString()}`),
  );
  const punchesByEmployee = new Map<string, typeof punches>();
  for (const p of punches) {
    const list = punchesByEmployee.get(p.employeeId) ?? [];
    list.push(p);
    punchesByEmployee.set(p.employeeId, list);
  }

  let marked = 0;
  const toCreate: Prisma.AttendanceDayCreateManyInput[] = [];
  const scheduleUpdates: Array<{ id: string }> = [];

  schedules.forEach((s, i) => {
    if (attendanceKeySet.has(`${s.employeeId}:${s.date.toISOString()}`)) return;
    const { from, to } = windows[i];
    const hasPunch = (punchesByEmployee.get(s.employeeId) ?? []).some((p) =>
      p.scheduleId === s.id || (p.scheduleId === null && p.timestamp >= from && p.timestamp <= to),
    );
    if (hasPunch) return;

    toCreate.push({
      companyId: s.companyId,
      employeeId: s.employeeId,
      branchId: s.branchId,
      scheduleId: s.id,
      date: s.date,
      scheduledStart: s.expectedStart,
      scheduledEnd: s.expectedEnd,
      status: "ABSENT" as AttendanceDayStatus,
      exceptionFlags: JSON.stringify(["ABSENT"]),
    });
    scheduleUpdates.push({ id: s.id });
    marked++;
  });

  if (toCreate.length > 0) {
    await db.attendanceDay.createMany({ data: toCreate, skipDuplicates: true });
    await Promise.all(
      scheduleUpdates.map((su) =>
        db.schedule.update({ where: { id: su.id }, data: { status: "ABSENT" } }),
      ),
    );
  }

  return { marked };
}

/**
 * Recalculate every attendance day a company already has on one date, e.g.
 * after a public holiday is added or removed for that date. Future dates have
 * no attendance yet and are skipped by the caller.
 */
export async function recalculateCompanyDate(companyId: string, ymd: string, timeZone?: string): Promise<number> {
  const date = dayKeyFromYmd(ymd);
  const tz = timeZone ?? await getCompanyTimeZone(companyId);
  const days = await db.attendanceDay.findMany({
    where: { companyId, date },
    select: { employeeId: true },
    take: 5000,
  });
  await eachLimit(days, 8, (day) => recalculateAttendanceDay({ employeeId: day.employeeId, date, timeZone: tz, quiet: true }));
  return days.length;
}

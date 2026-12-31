/**
 * Attendance import: our own template (a line per shift) or a fingerprint
 * device's log (a line per punch, e.g. ZKTeco attlog.dat or its Excel/CSV
 * export). Good lines are saved and the rest are listed; importing the same
 * file twice adds nothing.
 */
import { db } from "@/lib/db";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { punchTarget } from "@/lib/attendance/clock-rules";
import { SHIFT_WINDOW, addDaysYmd, dayKeyFromYmd, normalizeDayKey, pickScheduleForInstant, tenantYmd, ymdFromDayKey, zonedDateTime } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { codeIndex, findColumns, monthFirst, parseDay, parseTime, readSheet, workbook, type SheetError } from "./sheet";

/** More than this in one file would outlast the request; HR splits it by month. */
export const MAX_SHIFTS = 3000;
/** Two touches of the device this close together are one. */
const REPEAT_MS = 5 * 60_000;

export type SkipReason = "BAD_DATE" | "BAD_TIME" | "FUTURE" | "NO_EMPLOYEE" | "ALREADY_RECORDED" | "PERIOD_CLOSED" | "DUPLICATE_ROW";
type Shift = { employeeId: string; in: Date; out: Date | null };
export interface AttendancePreview {
  ok: boolean;
  fileError?: SheetError | "TOO_MANY_SHIFTS";
  source: "TEMPLATE" | "DEVICE";
  employees: Array<{ id: string; code: string; name: string; arabicName: string | null; shifts: number; missingOut: number; first: string; last: string }>;
  shifts: number;
  /** Punches not in the system yet. */
  newPunches: number;
  skipped: Array<{ reason: SkipReason; count: number; examples: string[] }>;
}
type Punch = { employeeId: string; type: "CLOCK_IN" | "CLOCK_OUT"; timestamp: Date; scheduleId: string | null; branchId: string | null };
type Plan = AttendancePreview & { punches: Punch[]; days: Array<{ employeeId: string; date: Date }> };

const COLUMNS = {
  code: ["كود الموظف", "كود", "رقم الموظف", "رقم المستخدم", "employee code", "employee id", "emp id", "code", "ac no", "acno", "enno", "enroll number", "enrollnumber", "user id", "userid", "person id", "pin", "id", "no", "badgenumber"],
  date: ["التاريخ", "تاريخ", "date", "day", "attendance date"],
  in: ["الحضور", "حضور", "وقت الحضور", "دخول", "clock in", "check in", "time in", "in"],
  out: ["الانصراف", "انصراف", "وقت الانصراف", "خروج", "clock out", "check out", "time out", "out"],
  at: ["الوقت", "وقت", "التاريخ والوقت", "time", "date time", "datetime", "date/time", "date and time", "timestamp", "punch time", "checktime", "sdate/time"],
} as const;

/**
 * A device rarely knows in from out (staff do not press the key), so the
 * order decides: the first touch is the clock-in, the next one within the
 * longest shift closes it. `open` is a clock-in already in the system.
 */
export function pairPunches(times: Date[], maxShiftMinutes: number, open: Date | null = null): Array<{ in: Date; out: Date | null }> {
  const shifts: Array<{ in: Date; out: Date | null }> = [];
  let start = open, last = open;
  for (const at of [...times].sort((a, b) => a.getTime() - b.getTime())) {
    if (last && at.getTime() - last.getTime() < REPEAT_MS) continue;
    last = at;
    if (start && at.getTime() - start.getTime() <= maxShiftMinutes * 60_000) { shifts.push({ in: start, out: at }); start = null; continue; }
    if (start) shifts.push({ in: start, out: null });
    start = at;
  }
  if (start) shifts.push({ in: start, out: null });
  return shifts;
}

export async function planAttendanceImport(companyId: string, data: Uint8Array, now = new Date()): Promise<Plan> {
  const fail = (fileError: AttendancePreview["fileError"]): Plan => ({ ok: false, fileError, source: "TEMPLATE", employees: [], shifts: 0, newPunches: 0, skipped: [], punches: [], days: [] });
  const sheet = await readSheet(data);
  if (!sheet.ok) return fail(sheet.code);

  const head = findColumns(sheet.rows, COLUMNS as unknown as Record<keyof typeof COLUMNS, string[]>, (f) => f.has("code") && (f.has("at") || (f.has("date") && f.has("in"))));
  // A device's raw log has no header: number, then date and time.
  const raw = !head && sheet.rows[0].cells.length >= 2 && Boolean(parseDay(sheet.rows[0].cells[1]) && parseTime(sheet.rows[0].cells[1]));
  if (!head && !raw) return fail("HEADERS_NOT_FOUND");
  const col = head?.col ?? { code: 0, at: 1 };
  const lines = head ? sheet.rows.slice(head.index + 1) : sheet.rows;
  if (lines.length === 0) return fail("NO_ROWS");
  const cell = (cells: string[], c: number | undefined) => (c === undefined ? "" : cells[c] ?? "");
  const byShift = col.date !== undefined && col.in !== undefined;
  const usDates = monthFirst(lines.map((l) => cell(l.cells, col.date ?? col.at)));

  const [timeZone, settings, employees] = await Promise.all([
    getCompanyTimeZone(companyId),
    db.companySettings.findUnique({ where: { companyId }, select: { maxShiftMinutes: true } }),
    db.employee.findMany({ where: { companyId, deletedAt: null }, select: { id: true, employeeCode: true, fullName: true, arabicName: true, branchId: true } }),
  ]);
  const maxShiftMinutes = settings?.maxShiftMinutes ?? SHIFT_WINDOW.UNSCHEDULED_MAX_SHIFT_MINUTES;
  const find = codeIndex(employees);
  const skips = new Map<SkipReason, { count: number; examples: Set<string> }>();
  const skip = (reason: SkipReason, example: string) => {
    const s = skips.get(reason) ?? { count: 0, examples: new Set<string>() };
    s.count++;
    if (s.examples.size < 8) s.examples.add(example);
    skips.set(reason, s);
  };

  let shifts: Shift[] = [];
  const touches = new Map<string, Date[]>();
  const seenTemplateShifts = new Set<string>();
  for (const line of lines) {
    const code = cell(line.cells, col.code);
    if (!code && !cell(line.cells, col.date ?? col.at)) continue;
    const employee = find(code);
    if (!employee) { skip("NO_EMPLOYEE", code || `#${line.row}`); continue; }
    const at = cell(line.cells, col.at);
    const ymd = parseDay(col.date !== undefined ? cell(line.cells, col.date) : at, usDates);
    if (!ymd) { skip("BAD_DATE", `#${line.row}`); continue; }
    if (byShift) {
      const inText = cell(line.cells, col.in), outText = cell(line.cells, col.out);
      if (!inText && !outText) continue; // a day off
      const start = parseTime(inText), end = outText ? parseTime(outText) : null;
      if (!start || (outText && !end)) { skip("BAD_TIME", `#${line.row}`); continue; }
      const clockIn = zonedDateTime(ymd, start, timeZone);
      // Ends at or before it starts: the next morning.
      const clockOut = end ? zonedDateTime(end <= start ? addDaysYmd(ymd, 1) : ymd, end, timeZone) : null;
      if ((clockOut ?? clockIn) > now) { skip("FUTURE", `#${line.row}`); continue; }
      // Canonicalize by resolved employee and instants, not spreadsheet text.
      // Repeated rows in this file have not reached the database yet.
      const shiftKey = JSON.stringify([employee.id, clockIn.getTime(), clockOut?.getTime() ?? null]);
      if (seenTemplateShifts.has(shiftKey)) { skip("DUPLICATE_ROW", `#${line.row}`); continue; }
      seenTemplateShifts.add(shiftKey);
      shifts.push({ employeeId: employee.id, in: clockIn, out: clockOut });
    } else {
      const time = parseTime(at);
      if (!time) { skip("BAD_TIME", `#${line.row}`); continue; }
      const instant = zonedDateTime(ymd, time, timeZone);
      if (instant > now) { skip("FUTURE", `#${line.row}`); continue; }
      touches.set(employee.id, [...(touches.get(employee.id) ?? []), instant]);
    }
  }

  const ids = [...new Set([...shifts.map((s) => s.employeeId), ...touches.keys()])];
  let from = Infinity, to = -Infinity;
  for (const t of [...shifts.flatMap((s) => [s.in, s.out ?? s.in]), ...[...touches.values()].flat()]) { from = Math.min(from, t.getTime()); to = Math.max(to, t.getTime()); }
  if (ids.length === 0) from = to = now.getTime();
  const range = { gte: new Date(from - 2 * 86_400_000), lte: new Date(to + 2 * 86_400_000) };
  const [existing, schedules, runs] = await Promise.all([
    db.punch.findMany({ where: { companyId, employeeId: { in: ids }, status: { not: "REJECTED" }, timestamp: range }, select: { employeeId: true, type: true, timestamp: true, source: true }, orderBy: { timestamp: "asc" } }),
    db.schedule.findMany({ where: { companyId, employeeId: { in: ids }, date: range } }),
    db.payrollRun.findMany({ where: { companyId, status: { in: ["APPROVED", "LOCKED"] } }, select: { year: true, month: true, periodStart: true, periodEnd: true } }),
  ]);
  const group = <T extends { employeeId: string }>(rows: T[]) => { const map = new Map<string, T[]>(); for (const r of rows) { const list = map.get(r.employeeId); if (list) list.push(r); else map.set(r.employeeId, [r]); } return map; };
  const punchesOf = group(existing), schedulesOf = group(schedules);

  for (const [employeeId, times] of touches) {
    const first = Math.min(...times.map((t) => t.getTime()));
    const before = (punchesOf.get(employeeId) ?? []).filter((p) => p.timestamp.getTime() < first).at(-1);
    const open = before?.source === "IMPORT" && before.type === "CLOCK_IN" && first - before.timestamp.getTime() <= maxShiftMinutes * 60_000 ? before.timestamp : null;
    shifts.push(...pairPunches(times, maxShiftMinutes, open).map((s) => ({ employeeId, ...s })));
  }
  if (shifts.length > MAX_SHIFTS) return fail("TOO_MANY_SHIFTS");

  const byId = new Map(employees.map((e) => [e.id, e]));
  const punches: Punch[] = [];
  const days = new Map<string, { employeeId: string; date: Date }>();
  const kept: Shift[] = [];
  for (const shift of shifts) {
    const employee = byId.get(shift.employeeId)!;
    const todayYmd = tenantYmd(shift.in, timeZone);
    const own = schedulesOf.get(shift.employeeId) ?? [];
    const near = own.filter((s) => Math.abs(normalizeDayKey(s.date).getTime() - dayKeyFromYmd(todayYmd).getTime()) <= 86_400_000);
    const { dayKey, schedule } = punchTarget({
      type: "CLOCK_IN", now: shift.in, timeZone, todayKey: dayKeyFromYmd(todayYmd),
      todaySchedule: near.find((s) => ymdFromDayKey(s.date) === todayYmd) ?? null,
      currentSchedule: pickScheduleForInstant(near, shift.in), lastPunch: null, lastPunchSchedule: null, maxShiftMinutes,
    });
    const label = `${employee.employeeCode} ${ymdFromDayKey(dayKey)}`;
    const closed = runs.some((r) => {
      const start = r.periodStart ?? new Date(Date.UTC(r.year, r.month - 1, 1)), end = r.periodEnd ?? new Date(Date.UTC(r.year, r.month, 0));
      return dayKey >= normalizeDayKey(start) && dayKey <= normalizeDayKey(end);
    });
    if (closed) { skip("PERIOD_CLOSED", label); continue; }
    const there = punchesOf.get(shift.employeeId) ?? [];
    const end = shift.out ?? shift.in;
    // The app, a manager or the kiosk already recorded this day: that stands.
    if (there.some((p) => p.source !== "IMPORT" && (tenantYmd(p.timestamp, timeZone) === todayYmd || (p.timestamp >= shift.in && p.timestamp <= end)))) { skip("ALREADY_RECORDED", label); continue; }
    kept.push(shift);
    const wanted: Punch[] = [{ employeeId: shift.employeeId, type: "CLOCK_IN", timestamp: shift.in, scheduleId: schedule?.id ?? null, branchId: schedule?.branchId ?? employee.branchId }];
    if (shift.out) wanted.push({ ...wanted[0], type: "CLOCK_OUT", timestamp: shift.out });
    const fresh = wanted.filter((w) => !there.some((p) => p.type === w.type && p.timestamp.getTime() === w.timestamp.getTime()));
    punches.push(...fresh);
    if (fresh.length) days.set(`${shift.employeeId}|${dayKey.getTime()}`, { employeeId: shift.employeeId, date: dayKey });
  }

  const people = group(kept);
  return {
    ok: punches.length > 0,
    source: byShift ? "TEMPLATE" : "DEVICE",
    employees: [...people].map(([id, list]) => {
      const e = byId.get(id)!;
      const ymds = list.map((s) => tenantYmd(s.in, timeZone)).sort();
      return { id, code: e.employeeCode, name: e.fullName, arabicName: e.arabicName, shifts: list.length, missingOut: list.filter((s) => !s.out).length, first: ymds[0], last: ymds.at(-1)! };
    }).sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true })),
    shifts: kept.length,
    newPunches: punches.length,
    skipped: [...skips].map(([reason, s]) => ({ reason, count: s.count, examples: [...s.examples] })),
    punches,
    days: [...days.values()],
  };
}

/** Saves the plan's punches together, then works out each day they touch. */
export async function commitAttendanceImport(companyId: string, plan: Plan, actorId: string): Promise<{ punches: number; days: number }> {
  const timeZone = await getCompanyTimeZone(companyId);
  await db.punch.createMany({
    data: plan.punches.map((p) => ({ ...p, companyId, insideGeofence: true, source: "IMPORT" as const, status: "ACCEPTED" as const, recordedById: actorId, userAgent: "import" })),
  });
  // One employee at a time, several employees at once: days of one person never race.
  const queues = [...plan.days.reduce((map, d) => map.set(d.employeeId, [...(map.get(d.employeeId) ?? []), d.date]), new Map<string, Date[]>())];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let next = queues.pop(); next; next = queues.pop()) {
      for (const date of next[1]) await recalculateAttendanceDay({ employeeId: next[0], date, timeZone, quiet: true });
    }
  }));
  return { punches: plan.punches.length, days: plan.days.length };
}

export function attendanceTemplate(locale: "ar" | "en"): Promise<Buffer> {
  const ar = locale === "ar";
  return workbook({
    name: ar ? "الحضور" : "Attendance", rtl: ar, helpName: ar ? "إرشادات" : "Help",
    headers: [
      { title: ar ? "كود الموظف *" : "Employee code *", width: 16, format: "@" },
      { title: ar ? "التاريخ *" : "Date *", width: 14, format: "yyyy-mm-dd" },
      { title: ar ? "الحضور *" : "Clock in *", width: 12, format: "hh:mm" },
      { title: ar ? "الانصراف" : "Clock out", width: 12, format: "hh:mm" },
    ],
    help: ar
      ? ["• كل سطر وردية واحدة لموظف واحد.", "• التاريخ هو يوم بداية الوردية. إذا كان الانصراف بعد منتصف الليل، اكتب وقته في السطر نفسه.", "• الوقت بنظام 24 ساعة (17:30) أو 5:30 م."]
      : ["• One shift of one employee per row.", "• The date is the day the shift started. A clock-out after midnight goes on the same row.", "• Times as 17:30 or 5:30 PM."],
  });
}

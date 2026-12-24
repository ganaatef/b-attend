/**
 * The week in numbers for the people a manager may see: totals against the
 * seven days before, each branch, and who needs a talk. Everything is counted
 * from the attendance record; nothing is guessed.
 */
import { db } from "@/lib/db";
import { addDaysYmd, dayKeyFromYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import type { Prisma } from "@prisma/client";

export type WeekTotals = { present: number; absent: number; lateDays: number; lateMinutes: number; overtimeMinutes: number; missingOut: number };
export type FollowUp = { employeeId: string; name: string; arabicName: string | null; branch: string | null; lateDays: number; lateMinutes: number; absent: number; missingOut: number };
export type WeekSummary = {
  from: string;
  to: string;
  now: WeekTotals;
  before: WeekTotals;
  branches: Array<{ id: string; name: string } & WeekTotals>;
  followUp: FollowUp[];
};

/** Late this often in one week, or absent this often, is worth a talk. */
export const REPEATED_LATE = 3;
export const REPEATED_ABSENCE = 2;
export const REPEATED_MISSING_OUT = 2;

const empty = (): WeekTotals => ({ present: 0, absent: 0, lateDays: 0, lateMinutes: 0, overtimeMinutes: 0, missingOut: 0 });

/** Days worked out of days that should have been worked. Null before there are any. */
export function attendanceRate(t: Pick<WeekTotals, "present" | "absent">): number | null {
  const due = t.present + t.absent;
  return due === 0 ? null : Math.round((t.present / due) * 100);
}

/** `to` is the last day of the week shown (a finished day). */
export async function weekSummary(companyId: string, team: Prisma.EmployeeWhereInput, to: string): Promise<WeekSummary> {
  const from = addDaysYmd(to, -6);
  const beforeFrom = addDaysYmd(from, -7);
  const [people, days] = await Promise.all([
    db.employee.findMany({
      where: { companyId, deletedAt: null, ...team },
      select: { id: true, fullName: true, arabicName: true, branchId: true, branch: { select: { name: true } } },
    }),
    db.attendanceDay.findMany({
      where: { companyId, date: { gte: dayKeyFromYmd(beforeFrom), lte: dayKeyFromYmd(to) }, employee: { deletedAt: null, ...team } },
      select: { employeeId: true, branchId: true, date: true, status: true, actualClockIn: true, lateMinutes: true, overtimeMinutes: true },
    }),
  ]);

  const byId = new Map(people.map((p) => [p.id, p]));
  const now = empty();
  const before = empty();
  const branches = new Map<string, WeekSummary["branches"][number]>();
  const each = new Map<string, WeekTotals>();
  const branchNames = new Map(people.flatMap((p) => (p.branchId && p.branch ? [[p.branchId, p.branch.name] as const] : [])));

  const add = (employeeId: string, branchId: string | null, ymd: string, day: Partial<WeekTotals>) => {
    const person = byId.get(employeeId);
    if (!person) return;
    const targets = ymd < from ? [before] : [now];
    if (ymd >= from) {
      const mine = each.get(employeeId) ?? empty();
      each.set(employeeId, mine);
      targets.push(mine);
      const id = branchId && branchNames.has(branchId) ? branchId : person.branchId;
      if (id) {
        const branch = branches.get(id) ?? { id, name: branchNames.get(id) ?? "", ...empty() };
        branches.set(id, branch);
        targets.push(branch);
      }
    }
    for (const total of targets) for (const [key, value] of Object.entries(day)) total[key as keyof WeekTotals] += value;
  };

  for (const d of days) {
    const ymd = ymdFromDayKey(d.date);
    if (d.status === "ABSENT") add(d.employeeId, d.branchId, ymd, { absent: 1 });
    else if (d.actualClockIn) {
      add(d.employeeId, d.branchId, ymd, {
        present: 1,
        lateDays: d.lateMinutes > 0 ? 1 : 0,
        lateMinutes: d.lateMinutes,
        overtimeMinutes: d.overtimeMinutes,
        missingOut: d.status === "MISSING_CLOCK_OUT" ? 1 : 0,
      });
    }
  }

  const followUp = [...each]
    .filter(([, t]) => t.lateDays >= REPEATED_LATE || t.absent >= REPEATED_ABSENCE || t.missingOut >= REPEATED_MISSING_OUT)
    .sort(([, a], [, b]) => b.absent - a.absent || b.lateDays - a.lateDays || b.lateMinutes - a.lateMinutes)
    .map(([employeeId, t]) => {
      const p = byId.get(employeeId)!;
      return { employeeId, name: p.fullName, arabicName: p.arabicName, branch: p.branch?.name ?? null, lateDays: t.lateDays, lateMinutes: t.lateMinutes, absent: t.absent, missingOut: t.missingOut };
    });

  return {
    from,
    to,
    now,
    before,
    // The branch that needs the most attention first.
    branches: [...branches.values()].sort((a, b) => (attendanceRate(a) ?? 101) - (attendanceRate(b) ?? 101) || b.lateDays - a.lateDays),
    followUp,
  };
}

/**
 * What keeps a payroll run from being approved: staff paid by the day or the
 * hour with a clock-in and no clock-out (the day would be paid as zero), and
 * lines whose attendance changed after they were calculated.
 */
import { db } from "@/lib/db";
import { eachLimit } from "@/lib/each-limit";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { tenantDayKey, ymdFromDayKey } from "@/lib/time/tenant-time";
import { runPeriod } from "./payroll-period";
import { summarizeAttendanceForPayroll } from "./payroll";

export interface ApprovalBlockers {
  missingClockOut: Array<{ employeeId: string; days: string[] }>;
  /** Employee ids. */
  outdated: string[];
}

export async function payrollApprovalBlockers(run: { id: string; companyId: string; year: number; month: number; periodStart: Date | null; periodEnd: Date | null }): Promise<ApprovalBlockers> {
  const { companyId } = run;
  const lines = await db.payrollRunLine.findMany({
    where: { payrollRunId: run.id, companyId, employee: { payrollProfile: { is: { active: true, salaryType: { in: ["DAILY", "HOURLY"] } } } } },
    select: { employeeId: true, presentDays: true, workedHours: true },
  });
  if (lines.length === 0) return { missingClockOut: [], outdated: [] };
  const period = runPeriod(run);
  const today = tenantDayKey(new Date(), await getCompanyTimeZone(companyId));
  const open = await db.attendanceDay.findMany({
    where: {
      companyId, employeeId: { in: lines.map((l) => l.employeeId) }, date: { gte: period.start, lte: period.end, lt: today },
      actualClockIn: { not: null }, actualClockOut: null, status: { notIn: ["LEAVE", "OFF", "HOLIDAY", "ABSENT"] },
    },
    select: { employeeId: true, date: true }, orderBy: { date: "asc" },
  });
  const byEmployee = new Map<string, string[]>();
  for (const day of open) byEmployee.set(day.employeeId, [...(byEmployee.get(day.employeeId) ?? []), ymdFromDayKey(day.date)]);

  const outdated: string[] = [];
  await eachLimit(lines, 6, async (line) => {
    const now = await summarizeAttendanceForPayroll(line.employeeId, companyId, run.year, run.month, db, period);
    if (now.presentDays !== line.presentDays || Math.abs(now.workedHours - line.workedHours) > 0.01) outdated.push(line.employeeId);
  });
  return { missingClockOut: [...byEmployee].map(([employeeId, days]) => ({ employeeId, days })), outdated };
}

/**
 * What keeps a payroll run from being approved: staff paid by the day or the
 * hour with a clock-in and no clock-out (the day would be paid as zero), and
 * lines whose attendance changed after they were calculated.
 */
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { eachLimit } from "@/lib/each-limit";
import { resolveTimeZone, tenantDayKey, ymdFromDayKey } from "@/lib/time/tenant-time";
import { runPeriod } from "./payroll-period";
import { summarizeAttendanceForPayroll, type AttendanceSummary } from "./payroll";
import { companyPayRulesFrom, eligibleOvertimeDays, type CompanyPayRules } from "./work-pay-rules";

export interface ApprovalBlockers {
  missingClockOut: Array<{ employeeId: string; days: string[] }>;
  /** Employee ids. */
  outdated: string[];
}

type AttendanceFigures = Pick<AttendanceSummary, "scheduledDays" | "presentDays" | "absentDays" | "leaveDays" | "offDays" | "workedHours" | "overtimeHours" | "lateMinutes" | "earlyLeaveMinutes">;

/** Compare exactly the attendance counters saved on a calculated payroll line. */
export function payrollAttendanceChanged(line: AttendanceFigures, summary: AttendanceSummary, company: CompanyPayRules): boolean {
  const eligibleHours = Math.round((eligibleOvertimeDays(summary.overtimeDays ?? [], company).reduce((minutes, day) => minutes + day.overtimeMinutes, 0) / 60) * 100) / 100;
  return line.scheduledDays !== summary.scheduledDays || line.presentDays !== summary.presentDays ||
    line.absentDays !== summary.absentDays || line.leaveDays !== summary.leaveDays || line.offDays !== summary.offDays ||
    Math.abs(line.workedHours - summary.workedHours) > 0.01 || Math.abs(line.overtimeHours - eligibleHours) > 0.01 ||
    line.lateMinutes !== summary.lateMinutes || line.earlyLeaveMinutes !== summary.earlyLeaveMinutes;
}

export async function payrollApprovalBlockers(run: { id: string; companyId: string; year: number; month: number; periodStart: Date | null; periodEnd: Date | null }, client: Prisma.TransactionClient = db): Promise<ApprovalBlockers> {
  const { companyId } = run;
  const lines = await client.payrollRunLine.findMany({
    where: { payrollRunId: run.id, companyId, employee: { payrollProfile: { is: { active: true } } } },
    select: { employeeId: true, scheduledDays: true, presentDays: true, absentDays: true, leaveDays: true, offDays: true, workedHours: true, overtimeHours: true, lateMinutes: true, earlyLeaveMinutes: true, employee: { select: { payrollProfile: { select: { salaryType: true } } } } },
  });
  if (lines.length === 0) return { missingClockOut: [], outdated: [] };
  const period = runPeriod(run);
  const companySettings = await client.companySettings.findUnique({ where: { companyId } });
  const today = tenantDayKey(new Date(), resolveTimeZone(companySettings?.timezone));
  const dailyHourly = lines.filter(l => ["DAILY", "HOURLY"].includes(l.employee.payrollProfile?.salaryType ?? "")).map(l => l.employeeId);
  const open = await client.attendanceDay.findMany({
    where: {
      companyId, employeeId: { in: dailyHourly }, date: { gte: period.start, lte: period.end, lt: today },
      actualClockIn: { not: null }, actualClockOut: null, status: { notIn: ["LEAVE", "OFF", "HOLIDAY", "ABSENT"] },
    },
    select: { employeeId: true, date: true }, orderBy: { date: "asc" },
  });
  const company = companyPayRulesFrom(companySettings);
  const byEmployee = new Map<string, string[]>();
  for (const day of open) byEmployee.set(day.employeeId, [...(byEmployee.get(day.employeeId) ?? []), ymdFromDayKey(day.date)]);

  const outdated: string[] = [];
  await eachLimit(lines, 6, async (line) => {
    const now = await summarizeAttendanceForPayroll(line.employeeId, companyId, run.year, run.month, client, period);
    if (payrollAttendanceChanged(line, now, company)) outdated.push(line.employeeId);
  });
  return { missingClockOut: [...byEmployee].map(([employeeId, days]) => ({ employeeId, days })), outdated: outdated.sort() };
}

/**
 * What keeps a payroll run from being approved: staff paid by the day or the
 * hour with a clock-in and no clock-out (the day would be paid as zero), and
 * lines whose attendance changed after they were calculated.
 */
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { eachLimit } from "@/lib/each-limit";
import { resolveTimeZone, tenantDayKey, ymdFromDayKey } from "@/lib/time/tenant-time";
import { advanceRunCandidates } from "./salary-advances";
import { payableEmployeesWhere } from "./payable-employees";
import { runPeriod } from "./payroll-period";
import { aggregateAdjustments, calculatePayrollLine, summarizeAttendanceForPayroll, type AttendanceSummary } from "./payroll";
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


/** Stale direct additions/deductions including advances claimed by this run.
 * Separate from attendance freshness; not a complete salary/rule input snapshot.
 */
export async function payrollFinancialBlockers(run: { id: string; companyId: string }, client: Prisma.TransactionClient = db): Promise<string[]> {
  return (await payrollFinancialBlockerDetails(run, client)).employees;
}

export async function payrollFinancialBlockerDetails(run: { id: string; companyId: string }, client: Prisma.TransactionClient = db): Promise<{ employees: string[]; misplacedAdvance: boolean }> {
  const { companyId, id: payrollRunId } = run;
  const [lines, adjustments, advances] = await Promise.all([
    client.payrollRunLine.findMany({ where: { companyId, payrollRunId }, select: { employeeId: true, grossAdditions: true, grossDeductions: true } }),
    client.payrollAdjustment.groupBy({ by: ["employeeId", "type"], where: { companyId, payrollRunId, status: "APPROVED" }, _sum: { amount: true } }),
    client.salaryAdvance.groupBy({ by: ["employeeId"], where: { companyId, deductInPayrollRunId: payrollRunId, status: "DEDUCTED" }, _sum: { amount: true } }),
  ]);
  const byEmployee = new Map<string, { additions: number; deductions: number }>();
  const amounts = (id: string) => {
    if (!byEmployee.has(id)) byEmployee.set(id, { additions: 0, deductions: 0 });
    return byEmployee.get(id)!;
  };
  for (const row of adjustments) {
    const aggregate = aggregateAdjustments([{ type: row.type, status: "APPROVED", amount: row._sum.amount ?? 0 }]);
    amounts(row.employeeId).additions += aggregate.additions;
    amounts(row.employeeId).deductions += aggregate.deductions;
  }
  for (const row of advances) amounts(row.employeeId).deductions += row._sum.amount ?? 0;
  const outdated = new Set<string>();
  const lineIds = new Set<string>();
  for (const line of lines) {
    const expected = amounts(line.employeeId);
    if (lineIds.has(line.employeeId) || line.grossAdditions !== expected.additions || line.grossDeductions !== expected.deductions) outdated.add(line.employeeId);
    lineIds.add(line.employeeId);
  }
  for (const [employeeId, expected] of byEmployee) if (!lineIds.has(employeeId) && (expected.additions || expected.deductions)) outdated.add(employeeId);
  const period = await client.payrollRun.findFirst({ where: { companyId, id: payrollRunId }, select: { year: true, month: true } });
  let misplacedAdvance = false;
  if (period) {
    const { eligible, misplaced } = await advanceRunCandidates({ companyId, payrollRunId, ...period, employeeIds: [...lineIds] }, client);
    for (const a of [...eligible, ...misplaced]) outdated.add(a.employeeId);
    misplacedAdvance = misplaced.length > 0;
  }
  return { employees: [...outdated].sort(), misplacedAdvance };
}


export const PAYROLL_AMOUNTS_CHANGED = "Payroll amounts changed after calculation. Recalculate, or reopen the approved run first.";
export const PAYROLL_ROSTER_CHANGED = "Payroll employee eligibility or active profiles changed. Correct the profiles and cancel and regenerate the run if the employee list changed.";

/** Read-only comparison using the same calculator as generation, under the
 * exclusive company barrier at approval/locking. Also detects stale legacy
 * lines. No persisted figures are rewritten or rounded differently here.
 */
export async function payrollCalculationBlocker(run: { id: string; companyId: string; year: number; month: number; periodStart: Date | null; periodEnd: Date | null }, client: Prisma.TransactionClient): Promise<string | null> {
  const { companyId } = run;
  const period = runPeriod(run);
  const [employees, lines] = await Promise.all([
    client.employee.findMany({ where: payableEmployeesWhere(companyId, period), select: { id: true, payrollProfile: { select: { active: true } } } }),
    client.payrollRunLine.findMany({ where: { companyId, payrollRunId: run.id }, select: { employeeId: true, baseSalary: true, overtimePay: true, absenceDeduction: true, lateDeduction: true, ruleDeductions: true, ruleIncentives: true, insuranceEmployee: true, insuranceEmployer: true, incomeTax: true, martyrsFund: true, statutoryCompanyPaid: true, needsAccountant: true, grossAdditions: true, grossDeductions: true, netAmount: true } }),
  ]);
  const employeeIds = new Set(employees.map(e => e.id));
  const lineIds = new Set(lines.map(l => l.employeeId));
  if (!lines.length || employeeIds.size !== lineIds.size || lineIds.size !== lines.length || employees.some(e => !lineIds.has(e.id) || !e.payrollProfile?.active)) return PAYROLL_ROSTER_CHANGED;
  const shared = new Map<string, Promise<unknown>>();
  for (const line of lines) {
    const calc = await calculatePayrollLine(line.employeeId, companyId, run.year, run.month, run.id, client, period, shared);
    if (calc.notes.includes("WARNING: No active payroll profile")) return PAYROLL_ROSTER_CHANGED;
    if (line.baseSalary !== calc.basePay || line.overtimePay !== calc.overtimePay || line.absenceDeduction !== calc.absenceDeduction || line.lateDeduction !== calc.lateDeduction || line.ruleDeductions !== calc.ruleDeductions || line.ruleIncentives !== calc.ruleIncentives || line.insuranceEmployee !== calc.insuranceEmployee || line.insuranceEmployer !== calc.insuranceEmployer || line.incomeTax !== calc.incomeTax || line.martyrsFund !== calc.martyrsFund || line.statutoryCompanyPaid !== calc.statutoryCompanyPaid || line.needsAccountant !== calc.needsAccountant || line.grossAdditions !== calc.grossAdditions || line.grossDeductions !== calc.grossDeductions || line.netAmount !== calc.netAmount) return PAYROLL_AMOUNTS_CHANGED;
  }
  return null;
}

/**
 * Payroll calculation engine.
 *
 * Generates payroll run lines from AttendanceDay data + PayrollProfile.
 * Transparent, configurable — no hardcoded tax/social insurance.
 *
 * NOTE: Tax and social insurance are NOT calculated in this MVP.
 * All outputs require accountant review before real salary payment.
 */

import { recordAbsences } from "@/lib/attendance/record-absences";
import { dayPayFor } from "./attendance-rules";
import { MAX_PENALTY_DAYS, capRulePenalties } from "./penalty-policy";
import { employeeRuleOutcome, loadActiveAttendanceRules } from "./attendance-rules-db";
import { db } from "@/lib/db";
import { PAYROLL_BUSY_MESSAGE, tryPayrollMutationLock, tryPayrollTransitionLock } from "./payroll-guard";
import { payrollPeriod, runPeriod, type PayrollPeriod } from "./payroll-period";
import { payableEmployeesWhere } from "./payable-employees";
import { resolveTimeZone } from "@/lib/time/tenant-time";
import type { PayrollRunStatus, Prisma } from "@prisma/client";
import { loadRuleForMonth } from "./payroll-rules";
import { applyOvertimeApprovals, overtimeRequestPolicy } from "@/lib/attendance/overtime-requests";
import { calcOvertime, classifyOvertimeDay, computeStatutory, sumOvertime, type OvertimeDayInput } from "./payroll-statutory";
import { sumAdvanceDeductions } from "./salary-advance-rules";
import {
  applyCompanyOvertimeRule,
  companyPayRulesFrom,
  eligibleOvertimeDays,
  overtimeHourlyRate,
  premiumWorkPay,
  type CompanyPayRules,
} from "./work-pay-rules";
import { ADVANCE_LATER_RUN_MESSAGE, claimAdvancesForPayrollRun } from "./salary-advances";
import { anyStatutoryEnabled, computeCompanyStatutory, statutoryConfigFrom, withLawFigures } from "./statutory-config";

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

export interface AttendanceSummary {
  employeeId: string;
  scheduledDays: number;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  offDays: number;
  workedHours: number;
  overtimeHours: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  /** Days with overtime, for tiered overtime pay. */
  overtimeDays?: OvertimeDayInput[];
  /** Work on weekly days off (REST_DAY_WORK) and public holidays (HOLIDAY_WORK). */
  restDayWorkDays?: number;
  restDayWorkMinutes?: number;
  holidayWorkDays?: number;
  holidayWorkMinutes?: number;
  /**
   * Companies with overtime requests: shifts whose request is still pending
   * (not paid in this calculation) and overtime minutes not approved.
   */
  overtimePendingDays?: number;
  overtimePendingMinutes?: number;
  overtimeUnapprovedMinutes?: number;
  /** Absences covered by a paid suspension. */
  suspendedDays?: number;
  /** Days of service when the employee left mid-month, else null. */
  serviceDays?: number | null;
}

export interface PayrollCalcResult {
  employeeId: string;
  basePay: number;
  overtimePay: number;
  grossAdditions: number;
  grossDeductions: number;
  /** Salary advances recovered in this line (already included in grossDeductions). */
  advanceDeduction: number;
  absenceDeduction: number;
  lateDeduction: number;
  /** Company penalty / incentive rules (src/lib/hr/attendance-rules.ts). */
  ruleDeductions: number;
  ruleIncentives: number;
  insuranceEmployee: number;
  insuranceEmployer: number;
  incomeTax: number;
  martyrsFund: number;
  /** Employee-side insurance/tax the company paid instead of deducting it. */
  statutoryCompanyPaid: number;
  needsAccountant: boolean;
  netAmount: number;
  notes: string;
  summary: AttendanceSummary;
}

// ─────────────────────────────────────────────
// Attendance summary
// ─────────────────────────────────────────────

/**
 * Days of service in the payroll period (at most 30) for someone who joined or
 * left inside it; null for a full period. Weekly days off inside the service
 * count; absences are deducted separately as in any month. A start date the
 * company never entered (it is just the day they were added) is not used.
 */
export function serviceDaysInMonth(service: { startDate: Date | null; endDate: Date | null; startDateConfirmed?: boolean } | null, periodStart: Date, periodEnd: Date): number | null {
  const day = (d: Date) => Math.floor(d.getTime() / 86_400_000);
  const first = day(periodStart);
  const last = day(periodEnd);
  const from = service?.startDate && service.startDateConfirmed ? Math.max(first, day(service.startDate)) : first;
  const to = service?.endDate ? Math.min(last, day(service.endDate)) : last;
  if (from === first && to === last) return null;
  return Math.max(0, Math.min(30, to - from + 1));
}

export async function summarizeAttendanceForPayroll(
  employeeId: string,
  companyId: string,
  year: number,
  month: number,
  client: Prisma.TransactionClient = db,
  period?: PayrollPeriod,
): Promise<AttendanceSummary> {
  // Day keys are UTC midnight of tenant dates; bound them by the company's payroll period.
  const { start: monthStart, end: monthEnd } = period ?? (await payrollPeriod(companyId, year, month, client));

  const [allDays, allSchedules, service, suspensions] = await Promise.all([
    client.attendanceDay.findMany({
      where: {
        employeeId,
        companyId,
        date: { gte: monthStart, lte: monthEnd },
      },
      orderBy: { date: "asc" },
    }),
    client.schedule.findMany({
      where: {
        employeeId,
        companyId,
        date: { gte: monthStart, lte: monthEnd },
      },
    }),
    client.employee.findFirst({ where: { id: employeeId, companyId }, select: { startDate: true, endDate: true, startDateConfirmed: true } }),
    client.investigation.findMany({
      where: { companyId, employeeId, suspendedFrom: { lte: monthEnd }, suspendedUntil: { gte: monthStart } },
      select: { suspendedFrom: true, suspendedUntil: true },
    }),
  ]);
  // Nothing after the last working day counts.
  const lastDay = service?.endDate ?? null;
  const attendanceDays = lastDay ? allDays.filter((day) => !day.date || day.date <= lastDay) : allDays;
  const schedules = lastDay ? allSchedules.filter((shift) => shift.date <= lastDay) : allSchedules;
  const suspendedOn = (date: Date | null) => Boolean(date && suspensions.some((s) => s.suspendedFrom! <= date && s.suspendedUntil! >= date));
  let suspendedDays = 0;

  // Overtime requests (opt-in per company, from the moment they were turned
  // on): only approved minutes count for those shifts. Everything else keeps
  // its recorded overtime, exactly as before.
  const settings = await client.companySettings.findUnique({
    where: { companyId },
    select: {
      overtimeEnabled: true,
      requireApprovalOvertime: true,
      overtimeMinMinutes: true,
      overtimeRequestMode: true,
      overtimeApproverLevel: true,
      overtimeRequestsFrom: true,
    },
  });
  const overtimePolicy = overtimeRequestPolicy(settings);
  const overtimeRequests = overtimePolicy.active
    ? await client.approvalRequest.findMany({
        where: { companyId, employeeId, type: "OVERTIME", date: { gte: monthStart, lte: monthEnd } },
        select: { date: true, status: true, proposedMinutes: true, approvedMinutes: true },
      })
    : [];
  const approvals = applyOvertimeApprovals(
    attendanceDays.map((day) => ({ ...day, date: day.date ?? monthStart })),
    overtimeRequests.filter((request): request is typeof request & { date: Date } => request.date !== null),
    overtimePolicy,
  );
  const paidDays = approvals.days;

  // Rest days given at closing sit on the schedule too; they are not planned shifts.
  const scheduledDays = schedules.filter((s) => s.status !== "OFF" || s.shiftPolicyId).length || attendanceDays.length;
  let presentDays = 0;
  let absentDays = 0;
  let leaveDays = 0;
  let offDays = 0;
  let totalWorkedMinutes = 0;
  let totalOvertimeMinutes = 0;
  let totalLateMinutes = 0;
  let totalEarlyLeaveMinutes = 0;
  let restDayWorkDays = 0;
  let restDayWorkMinutes = 0;
  let holidayWorkDays = 0;
  let holidayWorkMinutes = 0;
  const overtimeDays: OvertimeDayInput[] = [];

  for (const ad of paidDays) {
    // Suspended for an investigation: full pay, never an absence.
    if (ad.status === "ABSENT" && suspendedOn(ad.date)) {
      suspendedDays++;
      continue;
    }
    switch (ad.status) {
      case "ON_TIME":
      case "LATE":
      case "OVERTIME":
      case "EARLY_LEAVE":
      case "LATE_AND_EARLY_LEAVE":
        presentDays++;
        break;
      case "NO_SCHEDULE":
        // Came and left without a planned shift: a worked day like any other.
        if (ad.actualClockIn && ad.actualClockOut) presentDays++;
        break;
      case "ABSENT":
        absentDays++;
        break;
      case "LEAVE":
        leaveDays++;
        break;
      case "OFF":
      case "HOLIDAY":
        offDays++;
        break;
      case "REST_DAY_WORK":
        restDayWorkDays++;
        restDayWorkMinutes += ad.workedMinutes;
        break;
      case "HOLIDAY_WORK":
        holidayWorkDays++;
        holidayWorkMinutes += ad.workedMinutes;
        break;
      default:
        break;
    }
    totalWorkedMinutes += ad.workedMinutes;
    totalOvertimeMinutes += ad.overtimeMinutes;
    if (ad.overtimeMinutes > 0) {
      overtimeDays.push({ date: ad.date, status: ad.status, workedMinutes: ad.workedMinutes, overtimeMinutes: ad.overtimeMinutes, scheduledEnd: ad.scheduledEnd, actualClockOut: ad.actualClockOut });
    }
    totalLateMinutes += ad.lateMinutes;
    totalEarlyLeaveMinutes += ad.earlyLeaveMinutes;
  }

  return {
    employeeId,
    scheduledDays,
    presentDays,
    absentDays,
    leaveDays,
    offDays,
    workedHours: Math.round((totalWorkedMinutes / 60) * 100) / 100,
    overtimeHours: Math.round((totalOvertimeMinutes / 60) * 100) / 100,
    lateMinutes: totalLateMinutes,
    earlyLeaveMinutes: totalEarlyLeaveMinutes,
    overtimeDays,
    restDayWorkDays,
    restDayWorkMinutes,
    holidayWorkDays,
    holidayWorkMinutes,
    overtimePendingDays: approvals.pendingDays,
    overtimePendingMinutes: approvals.pendingMinutes,
    overtimeUnapprovedMinutes: approvals.unapprovedMinutes,
    suspendedDays,
    serviceDays: serviceDaysInMonth(service, monthStart, monthEnd),
  };
}

/**
 * The attendance figures base pay is computed from. Premium work days (weekly
 * day off, public holiday) paid at the company's rate are paid in full by
 * that premium, so daily/hourly base pay leaves them out; when the company
 * compensates with a day off instead, they count as ordinary worked days.
 * Monthly base pay is the salary either way.
 */
export function baseSummaryForPay(summary: AttendanceSummary, company: CompanyPayRules): AttendanceSummary {
  const restComp = company.restDayCompensation === "COMP_DAY";
  const holidayComp = company.holidayCompensation === "COMP_DAY";
  const compDays = (restComp ? summary.restDayWorkDays ?? 0 : 0) + (holidayComp ? summary.holidayWorkDays ?? 0 : 0);
  const premiumMinutes = (restComp ? 0 : summary.restDayWorkMinutes ?? 0) + (holidayComp ? 0 : summary.holidayWorkMinutes ?? 0);
  return {
    ...summary,
    presentDays: summary.presentDays + compDays + (summary.suspendedDays ?? 0),
    workedHours: Math.max(0, Math.round((summary.workedHours - premiumMinutes / 60 + (summary.suspendedDays ?? 0) * 8) * 100) / 100),
  };
}

// ─────────────────────────────────────────────
// Base pay calculations
// ─────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calculateBasePay(
  profile: { salaryType: string; baseSalary: number; dailyRate?: number | null; hourlyRate?: number | null },
  summary: AttendanceSummary,
  notes: string[]
): number {
  switch (profile.salaryType) {
    case "MONTHLY": {
      if (summary.serviceDays != null) {
        const pay = Math.round((profile.baseSalary / 30) * summary.serviceDays);
        notes.push(`Base pay = ${summary.serviceDays} day(s) of service × ${round2(profile.baseSalary / 30)} (joined or left during the period)`);
        return pay;
      }
      notes.push("Base pay = monthly salary (full month)");
      return profile.baseSalary;
    }
    case "DAILY": {
      const dr = profile.dailyRate ?? profile.baseSalary / 30;
      const pay = Math.round(summary.presentDays * dr);
      notes.push(`Base pay = ${summary.presentDays} present days × ${round2(dr)} daily rate`);
      return pay;
    }
    case "HOURLY": {
      const hr = profile.hourlyRate ?? profile.baseSalary / 30 / 8;
      const pay = Math.round(summary.workedHours * hr);
      notes.push(`Base pay = ${summary.workedHours} worked hours × ${round2(hr)} hourly rate`);
      return pay;
    }
    default:
      notes.push(`Unknown salary type: ${profile.salaryType}, defaulting to 0`);
      return 0;
  }
}

export function calculateOvertimePay(
  profile: { salaryType: string; baseSalary: number; overtimeRateMultiplier: number; hourlyRate?: number | null; dailyRate?: number | null },
  overtimeHours: number,
  notes: string[]
): number {
  if (overtimeHours <= 0) return 0;

  let hourlyRate: number;
  switch (profile.salaryType) {
    case "MONTHLY":
      hourlyRate = profile.baseSalary / 30 / 8;
      break;
    case "DAILY":
      // A daily-paid employee's overtime follows their own daily rate.
      hourlyRate = (profile.dailyRate ?? profile.baseSalary / 30) / 8;
      break;
    case "HOURLY":
      hourlyRate = profile.hourlyRate ?? profile.baseSalary / 30 / 8;
      break;
    default:
      hourlyRate = 0;
  }

  const pay = Math.round(overtimeHours * hourlyRate * profile.overtimeRateMultiplier);
  notes.push(`Overtime = ${overtimeHours}h × ${round2(hourlyRate)} rate × ${profile.overtimeRateMultiplier}x multiplier`);
  return pay;
}

/** Monthly wage basis for the overtime hourly rate, or null when the salary type has no basis. */
export function overtimeMonthlyWage(profile: { salaryType: string; baseSalary: number; dailyRate?: number | null; hourlyRate?: number | null }): number {
  switch (profile.salaryType) {
    case "DAILY": return (profile.dailyRate ?? profile.baseSalary / 30) * 30;
    case "HOURLY": return (profile.hourlyRate ?? profile.baseSalary / 30 / 8) * 30 * 8;
    default: return profile.baseSalary;
  }
}

export function calculateAbsenceDeduction(
  profile: { salaryType: string; baseSalary: number; absenceDeductionRule?: string | null },
  absentDays: number,
  notes: string[]
): number {
  if (absentDays <= 0) return 0;
  if (profile.salaryType !== "MONTHLY") {
    notes.push(`Absence deduction skipped for ${profile.salaryType} salary (pay is per day/hour)`);
    return 0;
  }

  const dailyRate = profile.baseSalary / 30;
  const deduction = Math.round(absentDays * dailyRate);
  notes.push(`Absence deduction = ${absentDays} absent days × ${round2(dailyRate)} daily rate`);
  return deduction;
}

export function calculateLateDeduction(
  profile: { lateDeductionRule?: string | null },
  lateMinutes: number,
  notes: string[]
): number {
  if (lateMinutes <= 0) return 0;
  if (!profile.lateDeductionRule) {
    notes.push(`Late minutes: ${lateMinutes} (no deduction rule configured)`);
    return 0;
  }

  const rule = profile.lateDeductionRule;
  const numericRule = parseFloat(rule);
  if (!isNaN(numericRule) && numericRule >= 0) {
    notes.push(`Late deduction = ${lateMinutes} minutes × ${numericRule} per minute`);
    return Math.round(lateMinutes * numericRule);
  }

  notes.push(`Late minutes: ${lateMinutes} (unparsed rule: ${rule})`);
  return 0;
}

// ─────────────────────────────────────────────
// Adjustments
// ─────────────────────────────────────────────

export function aggregateAdjustments(
  adjustments: Array<{ type: string; amount: number; status: string }>
): { additions: number; deductions: number } {
  let additions = 0;
  let deductions = 0;

  const ADDITION_TYPES = ["BONUS", "ALLOWANCE", "OVERTIME_ADJUSTMENT"];
  const DEDUCTION_TYPES = ["DEDUCTION", "PENALTY", "MANUAL_CORRECTION"];

  for (const adj of adjustments) {
    if (adj.status !== "APPROVED") continue;
    if (ADDITION_TYPES.includes(adj.type)) {
      additions += adj.amount;
    } else if (DEDUCTION_TYPES.includes(adj.type)) {
      deductions += adj.amount;
    }
  }

  return { additions, deductions };
}

// ─────────────────────────────────────────────
// Full line calculation
// ─────────────────────────────────────────────

export async function calculatePayrollLine(
  employeeId: string,
  companyId: string,
  year: number,
  month: number,
  payrollRunId?: string,
  client: Prisma.TransactionClient = db,
  knownPeriod?: PayrollPeriod,
  /** Company settings and rules read once for a whole run instead of once per employee. */
  shared: Map<string, Promise<unknown>> = new Map(),
): Promise<PayrollCalcResult> {
  const once = <T>(key: string, load: () => Promise<T>): Promise<T> => {
    if (!shared.has(key)) shared.set(key, load());
    return shared.get(key) as Promise<T>;
  };
  const period = knownPeriod ?? (await payrollPeriod(companyId, year, month, client));
  const [profile, companySettings] = await Promise.all([
    client.payrollProfile.findFirst({ where: { employeeId, companyId, active: true } }),
    once("settings", () => client.companySettings.findUnique({ where: { companyId } })),
  ]);
  const company = companyPayRulesFrom(companySettings);

  const summary = await summarizeAttendanceForPayroll(employeeId, companyId, year, month, client, period);
  const notes: string[] = [];

  if (!profile) {
    notes.push("WARNING: No active payroll profile found. Line is a placeholder.");
    return {
      employeeId,
      basePay: 0,
      overtimePay: 0,
      grossAdditions: 0,
      grossDeductions: 0,
      advanceDeduction: 0,
      absenceDeduction: 0,
      lateDeduction: 0,
      ruleDeductions: 0,
      ruleIncentives: 0,
      insuranceEmployee: 0,
      insuranceEmployer: 0,
      incomeTax: 0,
      martyrsFund: 0,
      statutoryCompanyPaid: 0,
      needsAccountant: false,
      netAmount: 0,
      notes: notes.join("; "),
      summary,
    };
  }

  notes.push(`Salary type: ${profile.salaryType}`);

  const basePay = calculateBasePay(profile, baseSummaryForPay(summary, company), notes);
  let overtimePay: number;
  let overtimeFlag = false;
  const statutoryOn = !!(profile as { statutoryEnabled?: boolean }).statutoryEnabled;

  // Company overtime rules: off entirely, or only days whose extra time
  // reaches the company's minimum count.
  const rawOvertimeHours = summary.overtimeHours;
  const otDays = eligibleOvertimeDays(summary.overtimeDays ?? [], company);
  summary.overtimeHours = Math.round((otDays.reduce((m, d) => m + d.overtimeMinutes, 0) / 60) * 100) / 100;
  if ((summary.overtimePendingDays ?? 0) > 0) {
    notes.push(`OVERTIME PENDING: ${summary.overtimePendingDays} shift(s), ${summary.overtimePendingMinutes} min awaiting approval — not included`);
  }
  if ((summary.overtimeUnapprovedMinutes ?? 0) > 0) {
    notes.push(`Overtime not approved (rejected or never requested): ${summary.overtimeUnapprovedMinutes} min not paid`);
  }
  if (!company.overtimeEnabled && rawOvertimeHours > 0) notes.push(`Overtime is turned off for this company (${rawOvertimeHours}h not paid)`);
  else if (summary.overtimeHours < rawOvertimeHours) {
    notes.push(`Overtime under ${company.overtimeMinMinutes} minutes on a day is not counted (${Math.round((rawOvertimeHours - summary.overtimeHours) * 100) / 100}h)`);
  }

  const otRule = statutoryOn && (summary.overtimeHours > 0 || (summary.restDayWorkMinutes ?? 0) + (summary.holidayWorkMinutes ?? 0) > 0)
    ? await once("overtime", () => loadRuleForMonth("overtime", year, month, client))
    : null;
  if (otRule && summary.overtimeHours > 0) {
    const rule = applyCompanyOvertimeRule(otRule.value, company);
    const tiers = sumOvertime(otDays.map((d) => classifyOvertimeDay(d, rule, resolveTimeZone(companySettings?.timezone))));
    overtimePay = Math.round(calcOvertime(overtimeMonthlyWage(profile), tiers, rule).pay);
    notes.push(`Overtime = day ${tiers.day}h x${rule.dayMultiplier}, night ${tiers.night}h x${rule.nightMultiplier}, rest-day ${tiers.restDay}h x${rule.restDayMultiplier} = ${overtimePay}`);
    if (tiers.excessHours > 0) notes.push(`WARNING: ${tiers.excessHours}h exceed the ${rule.maxHoursPerDay}h daily cap and are unpaid`);
    for (const a of tiers.assumptions) notes.push(`Overtime assumption: ${a}`);
    overtimeFlag = !otRule.verifiedByAccountant;
    if (overtimeFlag) notes.push("NEEDS ACCOUNTANT: overtime tiers/night window not accountant-verified");
  } else {
    overtimePay = calculateOvertimePay(profile, summary.overtimeHours, notes);
  }

  // Work on weekly days off and public holidays, at the company's rates on
  // the same hourly wage overtime uses (or a compensatory day off instead).
  const premium = premiumWorkPay({
    hourlyRate: overtimeHourlyRate(profile, otRule?.value.dailyHours ?? 8),
    restDayMinutes: summary.restDayWorkMinutes ?? 0,
    restDays: summary.restDayWorkDays ?? 0,
    holidayMinutes: summary.holidayWorkMinutes ?? 0,
    holidayDays: summary.holidayWorkDays ?? 0,
  }, company);
  if ((summary.restDayWorkMinutes ?? 0) > 0) {
    notes.push(company.restDayCompensation === "COMP_DAY"
      ? `Rest-day work: ${summary.restDayWorkDays} day(s), compensatory day(s) off owed instead of pay`
      : `Rest-day work = ${Math.round(((summary.restDayWorkMinutes ?? 0) / 60) * 100) / 100}h x${company.restDayWorkRate} = ${premium.restDayPay}`);
  }
  if ((summary.holidayWorkMinutes ?? 0) > 0) {
    notes.push(company.holidayCompensation === "COMP_DAY"
      ? `Public holiday work: ${summary.holidayWorkDays} day(s), compensatory day(s) off owed instead of pay`
      : `Public holiday work = ${Math.round(((summary.holidayWorkMinutes ?? 0) / 60) * 100) / 100}h x${company.holidayWorkRate} = ${premium.holidayPay}`);
  }
  overtimePay += premium.restDayPay + premium.holidayPay;
  const absenceDeduction = calculateAbsenceDeduction(profile, summary.absentDays, notes);

  // Company penalty / incentive rules (opt-in). When the company has its own
  // lateness rules, they replace the per-minute late deduction so lateness is
  // never charged twice.
  const attendanceRules = await once("attendanceRules", () => loadActiveAttendanceRules(companyId, client));
  const lateByRules = attendanceRules.some((rule) => rule.kind === "PENALTY" && rule.trigger === "LATE");
  let lateDeduction: number;
  if (lateByRules) {
    lateDeduction = 0;
    if (summary.lateMinutes > 0) notes.push(`Late minutes: ${summary.lateMinutes} (handled by the company's penalty rules)`);
  } else {
    lateDeduction = calculateLateDeduction(profile, summary.lateMinutes, notes);
  }
  const ruleOutcome = await employeeRuleOutcome({ companyId, employeeId, year, month, period, rules: attendanceRules, dayPay: dayPayFor(profile), client });
  // Labour Law 14/2025: no more than five days' pay in penalties a month,
  // counting the penalty cases HR approved for the same month.
  const casePenalties = ruleOutcome.deductions > 0
    ? await client.penaltyCase.aggregate({ where: { companyId, employeeId, status: "APPROVED", occurredOn: { gte: period.start, lte: period.end } }, _sum: { days: true } })
    : null;
  const ruleDeductions = capRulePenalties(ruleOutcome.deductions, dayPayFor(profile), casePenalties?._sum.days ?? 0);
  if (ruleDeductions < ruleOutcome.deductions) notes.push(`Penalties limited to ${MAX_PENALTY_DAYS} days' pay a month (${ruleOutcome.deductions - ruleDeductions} not deducted)`);
  const ruleIncentives = ruleOutcome.incentives;
  if (ruleOutcome.hits.length > 0) {
    notes.push(`Company rules: penalties -${ruleDeductions} (${ruleOutcome.hits.filter((h) => h.kind === "PENALTY").length}, ${ruleOutcome.warnings} warning-only), incentives +${ruleIncentives}`);
  }

  // Only approved adjustments explicitly linked to this run count. Adjustments
  // with no run are not applied, so they cannot leak into every month.
  const adjustmentRows = payrollRunId
    ? await client.payrollAdjustment.findMany({
        where: { employeeId, companyId, payrollRunId, status: "APPROVED" },
        select: { type: true, amount: true, status: true },
      })
    : [];
  const { additions: grossAdditions, deductions: adjustmentDeductions } = aggregateAdjustments(adjustmentRows);
  if (grossAdditions || adjustmentDeductions) {
    notes.push(`Adjustments: +${grossAdditions} / -${adjustmentDeductions}`);
  }

  // Salary advances this run recovers. Like adjustment deductions they come
  // off net pay after statutory deductions, so they never change taxable pay.
  const advanceRows = payrollRunId
    ? await client.salaryAdvance.findMany({
        where: { employeeId, companyId, deductInPayrollRunId: payrollRunId, status: "DEDUCTED" },
        select: { amount: true },
      })
    : [];
  const advanceDeduction = sumAdvanceDeductions(advanceRows);
  if (advanceDeduction > 0) {
    notes.push(`Salary advance deduction: ${advanceDeduction} (${advanceRows.length} advance${advanceRows.length === 1 ? "" : "s"})`);
  }
  const grossDeductions = adjustmentDeductions + advanceDeduction;

  let insuranceEmployee = 0;
  let insuranceEmployer = 0;
  let incomeTax = 0;
  let martyrsFund = 0;
  let needsAccountant = overtimeFlag;
  if (summary.serviceDays != null && (companySettings?.statutoryConfig || statutoryOn)) {
    needsAccountant = true;
    notes.push("NEEDS ACCOUNTANT: check insurance and tax for the month the employee joined or left");
  }
  if ((summary.suspendedDays ?? 0) > 0) notes.push(`Suspended for an investigation: ${summary.suspendedDays} day(s), fully paid`);
  const grossEarnings = basePay + overtimePay + grossAdditions + ruleIncentives - absenceDeduction - lateDeduction - ruleDeductions;
  let statutoryCompanyPaid = 0;
  const p = profile as typeof profile & { statutoryEnabled?: boolean; insuranceEnrolled?: boolean; insurableWage?: number | null; statutoryExempt?: boolean; statutoryBorneBy?: string | null };
  const savedStatutory = companySettings?.statutoryConfig ? statutoryConfigFrom(companySettings.statutoryConfig) : null;
  const companyStatutory = savedStatutory?.insurance.followLaw
    ? withLawFigures(savedStatutory, (await once("social_insurance", () => loadRuleForMonth("social_insurance", year, month, client)))?.value)
    : savedStatutory;
  if (companyStatutory) {
    // The company's own setup (set by its HR) replaces the per-profile opt-in.
    if (!anyStatutoryEnabled(companyStatutory)) {
      notes.push("NOTE: The company has insurance, tax and martyrs fund turned off.");
    } else if (p.statutoryExempt) {
      notes.push("NOTE: This employee is exempt from the company's insurance and tax setup.");
    } else {
      const st = computeCompanyStatutory({
        config: companyStatutory,
        grossEarnings,
        insurableWage: p.insurableWage ?? profile.baseSalary,
        insuranceEnrolled: !!p.insuranceEnrolled,
        borneByOverride: p.statutoryBorneBy === "COMPANY" || p.statutoryBorneBy === "EMPLOYEE" ? p.statutoryBorneBy : null,
      });
      ({ insuranceEmployee, insuranceEmployer, incomeTax, martyrsFund } = st);
      statutoryCompanyPaid = st.companyPaid;
      needsAccountant = needsAccountant || st.needsReview;
      notes.push(`Statutory: insurance ${insuranceEmployee} (employer ${insuranceEmployer}), tax ${incomeTax}, martyrs fund ${martyrsFund}`);
      if (companyStatutory.insurance.enabled && !p.insuranceEnrolled) notes.push("Employee not enrolled in social insurance");
      if (st.notes.length) notes.push(st.needsReview ? `NEEDS REVIEW: ${st.notes.join(", ")}` : st.notes.join(", "));
    }
  } else if (p.statutoryEnabled) {
    const [insR, taxR, mfR] = await Promise.all([
      once("social_insurance", () => loadRuleForMonth("social_insurance", year, month, client)),
      once("income_tax", () => loadRuleForMonth("income_tax", year, month, client)),
      once("martyrs_fund", () => loadRuleForMonth("martyrs_fund", year, month, client)),
    ]);
    if (insR && taxR && mfR) {
      const st = computeStatutory(grossEarnings, p.insurableWage ?? profile.baseSalary, !!p.insuranceEnrolled, {
        insurance: { value: insR.value, verified: insR.verifiedByAccountant },
        tax: { value: taxR.value, verified: taxR.verifiedByAccountant },
        martyrs: { value: mfR.value, verified: mfR.verifiedByAccountant },
      });
      ({ insuranceEmployee, insuranceEmployer, incomeTax, martyrsFund } = st);
      needsAccountant = needsAccountant || st.needsAccountant;
      notes.push(`Statutory: insurance ${insuranceEmployee} (employer ${insuranceEmployer}), tax ${incomeTax}, martyrs fund ${martyrsFund}`);
      if (st.reasons.length) notes.push(`NEEDS ACCOUNTANT: ${st.reasons.join(", ")}`);
    } else {
      needsAccountant = true;
      notes.push("NEEDS ACCOUNTANT: statutory rules missing for this month; no statutory deductions applied.");
    }
  } else {
    notes.push("NOTE: Statutory deductions (insurance, tax, martyrs fund) are not enabled for this profile.");
  }

  // Amounts the company pays on the employee's behalf are not deducted.
  let netAmount = grossEarnings - grossDeductions - insuranceEmployee - incomeTax - martyrsFund + statutoryCompanyPaid;
  if (netAmount < 0) {
    notes.push(`WARNING: deductions exceed pay by ${-netAmount}; net amount clamped to 0 for accountant review.`);
    netAmount = 0;
  }

  return {
    employeeId,
    basePay,
    overtimePay,
    grossAdditions,
    grossDeductions,
    advanceDeduction,
    absenceDeduction,
    lateDeduction,
    ruleDeductions,
    ruleIncentives,
    insuranceEmployee,
    insuranceEmployer,
    incomeTax,
    martyrsFund,
    statutoryCompanyPaid,
    needsAccountant,
    netAmount,
    notes: notes.join("; "),
    summary,
  };
}

// ─────────────────────────────────────────────
// Run generation
// ─────────────────────────────────────────────

export interface GenerateRunOptions {
  companyId: string;
  month: number;
  year: number;
  createdById?: string;
  notes?: string;
}

export interface GenerateRunResult {
  runId: string;
  totalEmployees: number;
  linesCreated: number;
  missingProfileEmployeeIds: string[];
  warnings: string[];
}

/** Employees a run for this month would pay zero because their salary was never entered. */
export async function employeesMissingPayrollProfile(companyId: string, year: number, month: number) {
  const period = await payrollPeriod(companyId, year, month);
  return db.employee.findMany({
    where: { AND: [payableEmployeesWhere(companyId, period), { NOT: { payrollProfile: { is: { active: true } } } }] },
    select: { id: true, fullName: true, arabicName: true, employeeCode: true },
    orderBy: { fullName: "asc" },
  });
}

export async function generatePayrollRun(options: GenerateRunOptions): Promise<GenerateRunResult> {
  await recordAbsences(options.companyId, { now: true, from: (await payrollPeriod(options.companyId, options.year, options.month)).start });
  // A failed calculation must not leave an empty draft or consume advances.
  return db.$transaction(async client => {
    if (!await tryPayrollTransitionLock(client, options.companyId)) throw new Error(PAYROLL_BUSY_MESSAGE);
    return generatePayrollRunInTransaction(options, client);
  }, { isolationLevel: "ReadCommitted", timeout: 240_000 });
}

async function generatePayrollRunInTransaction(
  options: GenerateRunOptions,
  client: Prisma.TransactionClient,
): Promise<GenerateRunResult> {
  const { companyId, month, year, createdById, notes } = options;

  const existing = await client.payrollRun.findFirst({
    where: { companyId, month, year, status: { not: "CANCELLED" } },
  });
  // A draft left without lines is filled in, not refused.
  const empty = existing?.status === "DRAFT" && (await client.payrollRunLine.count({ where: { payrollRunId: existing.id } })) === 0 ? existing : null;
  if (existing && !empty) {
    throw new Error(`A payroll run for ${month}/${year} already exists (status: ${existing.status}). Cancel it first to create a new one.`);
  }

  const period = await payrollPeriod(companyId, year, month, client);
  const activeEmployees = await client.employee.findMany({
    where: payableEmployeesWhere(companyId, period),
    select: { startDate: true, startDateConfirmed: true, id: true, fullName: true, employeeCode: true },
    orderBy: { fullName: "asc" },
  });

  if (activeEmployees.length === 0) {
    throw new Error("No active employees found for this company.");
  }

  const missingProfileEmployeeIds: string[] = [];
  const warnings: string[] = [];

  const run = empty ?? await client.payrollRun.create({
    data: {
      companyId,
      month,
      year,
      status: "DRAFT",
      createdById,
      notes,
      periodStart: period.start,
      periodEnd: period.end,
    },
  });

  // Approved salary advances due by this month are deducted in this run.
  // Only employees with an active payroll profile get a real line to deduct from.
  const profiled = await client.payrollProfile.findMany({
    where: { companyId, active: true, employeeId: { in: activeEmployees.map((e) => e.id) } },
    select: { employeeId: true },
  });
  const advancesClaimed = await claimAdvancesForPayrollRun({
    companyId,
    payrollRunId: run.id,
    year,
    month,
    employeeIds: profiled.map((p) => p.employeeId),
  }, client);
  if (advancesClaimed > 0) warnings.push(`${advancesClaimed} approved salary advance(s) deducted in this run.`);

  const lineData: Array<{
    companyId: string;
    payrollRunId: string;
    employeeId: string;
    scheduledDays: number;
    presentDays: number;
    absentDays: number;
    leaveDays: number;
    offDays: number;
    workedHours: number;
    overtimeHours: number;
    lateMinutes: number;
    earlyLeaveMinutes: number;
    baseSalary: number;
    overtimePay: number;
    absenceDeduction: number;
    lateDeduction: number;
    ruleDeductions: number;
    ruleIncentives: number;
    insuranceEmployee: number;
    insuranceEmployer: number;
    incomeTax: number;
    martyrsFund: number;
    statutoryCompanyPaid: number;
    needsAccountant: boolean;
    grossAdditions: number;
    grossDeductions: number;
    netAmount: number;
    notes: string;
    status: "DRAFT" | "REVIEW" | "APPROVED" | "LOCKED";
  }> = [];

  const shared = new Map<string, Promise<unknown>>();
  for (const emp of activeEmployees) {
    const calc = await calculatePayrollLine(emp.id, companyId, year, month, run.id, client, period, shared);
    if (!emp.startDateConfirmed && emp.startDate && emp.startDate >= period.start) {
      warnings.push(`${emp.fullName} (${emp.employeeCode}): start date not entered by the company — paid the full month. Set the real start date and recalculate.`);
    }
    const summary = calc.summary;

    if (calc.notes.includes("WARNING: No active payroll profile")) {
      missingProfileEmployeeIds.push(emp.id);
      warnings.push(`${emp.fullName} (${emp.employeeCode}): No active payroll profile — line created with zero amounts.`);
    }
    if ((summary.overtimePendingDays ?? 0) > 0) {
      warnings.push(`${emp.fullName} (${emp.employeeCode}): ${summary.overtimePendingDays} overtime request(s) pending approval (${summary.overtimePendingMinutes} min) — not included until approved and the line is recalculated.`);
    }

    lineData.push({
      companyId,
      payrollRunId: run.id,
      employeeId: emp.id,
      scheduledDays: summary.scheduledDays,
      presentDays: summary.presentDays,
      absentDays: summary.absentDays,
      leaveDays: summary.leaveDays,
      offDays: summary.offDays,
      workedHours: summary.workedHours,
      overtimeHours: summary.overtimeHours,
      lateMinutes: summary.lateMinutes,
      earlyLeaveMinutes: summary.earlyLeaveMinutes,
      baseSalary: calc.basePay,
      overtimePay: calc.overtimePay,
      absenceDeduction: calc.absenceDeduction,
      lateDeduction: calc.lateDeduction,
      ruleDeductions: calc.ruleDeductions,
      ruleIncentives: calc.ruleIncentives,
      insuranceEmployee: calc.insuranceEmployee,
      insuranceEmployer: calc.insuranceEmployer,
      incomeTax: calc.incomeTax,
      martyrsFund: calc.martyrsFund,
      statutoryCompanyPaid: calc.statutoryCompanyPaid,
      needsAccountant: calc.needsAccountant,
      grossAdditions: calc.grossAdditions,
      grossDeductions: calc.grossDeductions,
      netAmount: calc.netAmount,
      notes: calc.notes,
      status: "DRAFT",
    });
  }

  await client.payrollRunLine.createMany({ data: lineData });

  return {
    runId: run.id,
    totalEmployees: activeEmployees.length,
    linesCreated: lineData.length,
    missingProfileEmployeeIds,
    warnings,
  };
}

// ─────────────────────────────────────────────
// Recalculate a single line
// ─────────────────────────────────────────────

/** Only these may still change; an approved run keeps the figures that were approved. */
export const OPEN_RUN_STATUSES: PayrollRunStatus[] = ["DRAFT", "REVIEW"];

export async function recalculateSingleLine(
  lineId: string,
  companyId: string,
  /** Retained for compatibility; fresh rules and stored period are read inside the transaction. */
  _shared?: { period: PayrollPeriod; rules: Map<string, Promise<unknown>> },
): Promise<{ ok: boolean; error?: string }> {
  return db.$transaction(async tx => {
    if (!await tryPayrollMutationLock(tx, companyId)) return { ok: false, error: PAYROLL_BUSY_MESSAGE };
    return recalculateSingleLineInTransaction(lineId, companyId, tx);
  }, { isolationLevel: "ReadCommitted", timeout: 60_000 });
}

/** Caller must already hold the company payroll barrier before reading financial inputs. */
export async function recalculateSingleLineInTransaction(
  lineId: string,
  companyId: string,
  tx: Prisma.TransactionClient,
): Promise<{ ok: boolean; error?: string }> {
  const line = await tx.payrollRunLine.findFirst({
    where: { id: lineId, companyId },
    include: { payrollRun: true },
  });
  if (!line) return { ok: false, error: "Line not found" };
  if (!OPEN_RUN_STATUSES.includes(line.payrollRun.status)) return { ok: false, error: "Approved payroll runs cannot change. Reopen the run first." };

  const claim = { companyId, payrollRunId: line.payrollRunId, year: line.payrollRun.year, month: line.payrollRun.month, employeeIds: [line.employeeId] };
  // Do not consume an advance when the employee has no active salary profile.
  const profile = await tx.payrollProfile.findFirst({ where: { companyId, employeeId: line.employeeId, active: true }, select: { id: true } });
  if (profile) {
    try {
      await claimAdvancesForPayrollRun(claim, tx);
    } catch (error) {
      // Candidate resolution detects the conflict before any write. Other
      // failures must escape so the whole transaction rolls back.
      if (error instanceof Error && error.message === ADVANCE_LATER_RUN_MESSAGE) return { ok: false, error: ADVANCE_LATER_RUN_MESSAGE };
      throw error;
    }
  }
  const calc = await calculatePayrollLine(line.employeeId, companyId, line.payrollRun.year, line.payrollRun.month, line.payrollRunId, tx, runPeriod(line.payrollRun));

  const saved = await tx.payrollRunLine.updateMany({
    where: { id: lineId, companyId, payrollRun: { status: { in: OPEN_RUN_STATUSES } } },
    data: {
      scheduledDays: calc.summary.scheduledDays,
      presentDays: calc.summary.presentDays,
      absentDays: calc.summary.absentDays,
      leaveDays: calc.summary.leaveDays,
      offDays: calc.summary.offDays,
      workedHours: calc.summary.workedHours,
      overtimeHours: calc.summary.overtimeHours,
      lateMinutes: calc.summary.lateMinutes,
      earlyLeaveMinutes: calc.summary.earlyLeaveMinutes,
      baseSalary: calc.basePay,
      overtimePay: calc.overtimePay,
      absenceDeduction: calc.absenceDeduction,
      lateDeduction: calc.lateDeduction,
      ruleDeductions: calc.ruleDeductions,
      ruleIncentives: calc.ruleIncentives,
      insuranceEmployee: calc.insuranceEmployee,
      insuranceEmployer: calc.insuranceEmployer,
      incomeTax: calc.incomeTax,
      martyrsFund: calc.martyrsFund,
      statutoryCompanyPaid: calc.statutoryCompanyPaid,
      needsAccountant: calc.needsAccountant,
      grossAdditions: calc.grossAdditions,
      grossDeductions: calc.grossDeductions,
      netAmount: calc.netAmount,
      notes: calc.notes,
    },
  });

  if (saved.count !== 1) throw new Error("Approved payroll runs cannot change. Reopen the run first.");
  return { ok: true };
}

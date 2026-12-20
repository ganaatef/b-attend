/**
 * Payroll calculation engine.
 *
 * Generates payroll run lines from AttendanceDay data + PayrollProfile.
 * Transparent, configurable — no hardcoded tax/social insurance.
 *
 * NOTE: Tax and social insurance are NOT calculated in this MVP.
 * All outputs require accountant review before real salary payment.
 */

import { db } from "@/lib/db";
import { monthKeyBounds } from "@/lib/time/tenant-time";
import type { Prisma } from "@prisma/client";
import { loadRuleForMonth } from "./payroll-rules";
import { calcOvertime, classifyOvertimeDay, computeStatutory, sumOvertime, type OvertimeDayInput } from "./payroll-statutory";
import { sumAdvanceDeductions } from "./salary-advance-rules";
import { claimAdvancesForPayrollRun } from "./salary-advances";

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
  insuranceEmployee: number;
  insuranceEmployer: number;
  incomeTax: number;
  martyrsFund: number;
  needsAccountant: boolean;
  netAmount: number;
  notes: string;
  summary: AttendanceSummary;
}

// ─────────────────────────────────────────────
// Attendance summary
// ─────────────────────────────────────────────

export async function summarizeAttendanceForPayroll(
  employeeId: string,
  companyId: string,
  year: number,
  month: number,
  client: Prisma.TransactionClient = db
): Promise<AttendanceSummary> {
  // Day keys are UTC midnight of tenant dates; bound them by calendar month.
  const { start: monthStart, end: monthEnd } = monthKeyBounds(year, month);

  const [attendanceDays, schedules] = await Promise.all([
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
  ]);

  const scheduledDays = schedules.length || attendanceDays.length;
  let presentDays = 0;
  let absentDays = 0;
  let leaveDays = 0;
  let offDays = 0;
  let totalWorkedMinutes = 0;
  let totalOvertimeMinutes = 0;
  let totalLateMinutes = 0;
  let totalEarlyLeaveMinutes = 0;
  const overtimeDays: OvertimeDayInput[] = [];

  for (const ad of attendanceDays) {
    switch (ad.status) {
      case "ON_TIME":
      case "LATE":
      case "OVERTIME":
      case "EARLY_LEAVE":
      case "LATE_AND_EARLY_LEAVE":
        presentDays++;
        break;
      case "ABSENT":
        absentDays++;
        break;
      case "LEAVE":
        leaveDays++;
        break;
      case "OFF":
        offDays++;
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
  client: Prisma.TransactionClient = db
): Promise<PayrollCalcResult> {
  const profile = await client.payrollProfile.findFirst({
    where: { employeeId, companyId, active: true },
  });

  const summary = await summarizeAttendanceForPayroll(employeeId, companyId, year, month, client);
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
      insuranceEmployee: 0,
      insuranceEmployer: 0,
      incomeTax: 0,
      martyrsFund: 0,
      needsAccountant: false,
      netAmount: 0,
      notes: notes.join("; "),
      summary,
    };
  }

  notes.push(`Salary type: ${profile.salaryType}`);

  const basePay = calculateBasePay(profile, summary, notes);
  let overtimePay: number;
  let overtimeFlag = false;
  const statutoryOn = !!(profile as { statutoryEnabled?: boolean }).statutoryEnabled;
  const otRule = statutoryOn && summary.overtimeHours > 0 && summary.overtimeDays?.length ? await loadRuleForMonth("overtime", year, month, client) : null;
  if (otRule) {
    const tiers = sumOvertime(summary.overtimeDays!.map((d) => classifyOvertimeDay(d, otRule.value)));
    overtimePay = Math.round(calcOvertime(overtimeMonthlyWage(profile), tiers, otRule.value).pay);
    notes.push(`Overtime = day ${tiers.day}h x${otRule.value.dayMultiplier}, night ${tiers.night}h x${otRule.value.nightMultiplier}, rest-day ${tiers.restDay}h x${otRule.value.restDayMultiplier} = ${overtimePay}`);
    if (tiers.excessHours > 0) notes.push(`WARNING: ${tiers.excessHours}h exceed the ${otRule.value.maxHoursPerDay}h daily cap and are unpaid`);
    for (const a of tiers.assumptions) notes.push(`Overtime assumption: ${a}`);
    overtimeFlag = !otRule.verifiedByAccountant;
    if (overtimeFlag) notes.push("NEEDS ACCOUNTANT: overtime tiers/night window not accountant-verified");
  } else {
    overtimePay = calculateOvertimePay(profile, summary.overtimeHours, notes);
  }
  const absenceDeduction = calculateAbsenceDeduction(profile, summary.absentDays, notes);
  const lateDeduction = calculateLateDeduction(profile, summary.lateMinutes, notes);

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
  const grossEarnings = basePay + overtimePay + grossAdditions - absenceDeduction - lateDeduction;
  const p = profile as typeof profile & { statutoryEnabled?: boolean; insuranceEnrolled?: boolean; insurableWage?: number | null };
  if (p.statutoryEnabled) {
    const [insR, taxR, mfR] = await Promise.all([
      loadRuleForMonth("social_insurance", year, month, client),
      loadRuleForMonth("income_tax", year, month, client),
      loadRuleForMonth("martyrs_fund", year, month, client),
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

  let netAmount = grossEarnings - grossDeductions - insuranceEmployee - incomeTax - martyrsFund;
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
    insuranceEmployee,
    insuranceEmployer,
    incomeTax,
    martyrsFund,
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

export async function generatePayrollRun(options: GenerateRunOptions): Promise<GenerateRunResult> {
  // A failed calculation must not leave an empty draft or consume advances.
  return db.$transaction((client) => generatePayrollRunInTransaction(options, client), { timeout: 60_000 });
}

async function generatePayrollRunInTransaction(
  options: GenerateRunOptions,
  client: Prisma.TransactionClient,
): Promise<GenerateRunResult> {
  const { companyId, month, year, createdById, notes } = options;

  const existing = await client.payrollRun.findFirst({
    where: { companyId, month, year, status: { not: "CANCELLED" } },
  });
  if (existing) {
    throw new Error(`A payroll run for ${month}/${year} already exists (status: ${existing.status}). Cancel it first to create a new one.`);
  }

  const activeEmployees = await client.employee.findMany({
    where: { companyId, deletedAt: null, status: "ACTIVE" },
    select: { id: true, fullName: true, employeeCode: true },
    orderBy: { fullName: "asc" },
  });

  if (activeEmployees.length === 0) {
    throw new Error("No active employees found for this company.");
  }

  const missingProfileEmployeeIds: string[] = [];
  const warnings: string[] = [];

  const run = await client.payrollRun.create({
    data: {
      companyId,
      month,
      year,
      status: "DRAFT",
      createdById,
      notes,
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
    insuranceEmployee: number;
    insuranceEmployer: number;
    incomeTax: number;
    martyrsFund: number;
    needsAccountant: boolean;
    grossAdditions: number;
    grossDeductions: number;
    netAmount: number;
    notes: string;
    status: "DRAFT" | "REVIEW" | "APPROVED" | "LOCKED";
  }> = [];

  for (const emp of activeEmployees) {
    const calc = await calculatePayrollLine(emp.id, companyId, year, month, run.id, client);
    const summary = calc.summary;

    if (calc.notes.includes("WARNING: No active payroll profile")) {
      missingProfileEmployeeIds.push(emp.id);
      warnings.push(`${emp.fullName} (${emp.employeeCode}): No active payroll profile — line created with zero amounts.`);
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
      insuranceEmployee: calc.insuranceEmployee,
      insuranceEmployer: calc.insuranceEmployer,
      incomeTax: calc.incomeTax,
      martyrsFund: calc.martyrsFund,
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

export async function recalculateSingleLine(
  lineId: string,
  companyId: string
): Promise<{ ok: boolean; error?: string }> {
  const line = await db.payrollRunLine.findFirst({
    where: { id: lineId, companyId },
    include: { payrollRun: true },
  });
  if (!line) return { ok: false, error: "Line not found" };
  if (line.payrollRun.status === "LOCKED") return { ok: false, error: "Cannot recalculate a locked payroll run" };

  const calc = await calculatePayrollLine(line.employeeId, companyId, line.payrollRun.year, line.payrollRun.month, line.payrollRunId);

  await db.payrollRunLine.update({
    where: { id: lineId },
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
      insuranceEmployee: calc.insuranceEmployee,
      insuranceEmployer: calc.insuranceEmployer,
      incomeTax: calc.incomeTax,
      martyrsFund: calc.martyrsFund,
      needsAccountant: calc.needsAccountant,
      grossAdditions: calc.grossAdditions,
      grossDeductions: calc.grossDeductions,
      netAmount: calc.netAmount,
      notes: calc.notes,
    },
  });

  return { ok: true };
}

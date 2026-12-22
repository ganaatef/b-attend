/**
 * B-Attend Staff: "Follow your month" (تابع شهرك) — eight counters for the
 * employee's own month and what is behind each:
 *   attendance, absence, penalties (company rules + warnings), deductions,
 *   overtime (approved / waiting), rest days, extra days (rest day or public
 *   holiday worked), permissions.
 * ?month=YYYY-MM (default this month). Money (deductions and the expected
 * pay so far) is shown only when the company lets employees see their
 * payslips; otherwise amounts are null and only counts are given.
 */
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { dayKeyFromYmd, tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { dayPayFor } from "@/lib/hr/attendance-rules";
import { employeeRuleOutcome, loadActiveAttendanceRules } from "@/lib/hr/attendance-rules-db";
import { overtimeRequestPolicy, shiftUsesRequests } from "@/lib/attendance/overtime-requests";
import { payrollMonthOf, payrollPeriod, periodYmd } from "@/lib/hr/payroll-period";
import { calculatePayrollLine } from "@/lib/hr/payroll";

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const NOT_WORKED = new Set(["ABSENT", "OFF", "LEAVE", "HOLIDAY"]);

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { companyId, id: employeeId } = context.employee;
  const timeZone = await getCompanyTimeZone(companyId);
  const todayYmd = tenantYmd(new Date(), timeZone);
  const current = await payrollMonthOf(companyId);
  const currentKey = `${current.year}-${String(current.month).padStart(2, "0")}`;
  const monthParam = request.nextUrl.searchParams.get("month") ?? currentKey;
  const match = MONTH.exec(monthParam);
  if (!match || Number(match[1]) < 2000 || monthParam > currentKey) return NextResponse.json({ error: "INVALID_MONTH" }, { status: 400 });
  const year = Number(match[1]);
  const month = Number(match[2]);
  const period = await payrollPeriod(companyId, year, month);
  const { start, end } = period;
  const running = monthParam === currentKey;
  const untilKey = running ? dayKeyFromYmd(todayYmd) : end;

  const [settings, days, warnings, permissions, overtimeRequests, profile, rules] = await Promise.all([
    db.companySettings.findUnique({ where: { companyId } }),
    db.attendanceDay.findMany({
      where: { companyId, employeeId, date: { gte: start, lte: untilKey } },
      orderBy: { date: "asc" },
      select: { date: true, status: true, lateMinutes: true, earlyLeaveMinutes: true, overtimeMinutes: true, actualClockIn: true, actualClockOut: true, scheduledEnd: true },
    }),
    db.employeeWarning.findMany({
      where: { companyId, employeeId, date: { gte: start, lte: end } },
      orderBy: { date: "asc" },
      select: { id: true, date: true, type: true, reason: true, actionTaken: true },
    }),
    db.approvalRequest.findMany({
      where: { companyId, employeeId, type: "PERMISSION_REQUEST", date: { gte: start, lte: end } },
      orderBy: { date: "asc" },
      select: { id: true, date: true, status: true, requestedData: true },
    }),
    db.approvalRequest.findMany({
      where: { companyId, employeeId, type: "OVERTIME", date: { gte: start, lte: end }, status: { in: ["PENDING", "APPROVED"] } },
      select: { date: true, status: true, proposedMinutes: true, approvedMinutes: true },
    }),
    db.payrollProfile.findFirst({ where: { companyId, employeeId, active: true } }),
    loadActiveAttendanceRules(companyId),
  ]);
  const showMoney = Boolean(settings?.showPayslipsToEmployees) && Boolean(profile);

  const counts = { attendance: 0, absence: 0, restDays: 0, extraDays: 0, leaveDays: 0, lateDays: 0, lateMinutes: 0 };
  const absenceDates: string[] = [];
  const extraDates: string[] = [];
  // Why each extra day counts: worked on the weekly rest day, or on a public holiday.
  const extraItems: Array<{ date: string; kind: "REST_DAY" | "HOLIDAY"; open: boolean }> = [];
  for (const day of days) {
    if (!NOT_WORKED.has(day.status) && day.actualClockIn) counts.attendance++;
    if (day.status === "ABSENT") { counts.absence++; absenceDates.push(ymdFromDayKey(day.date)); }
    if (day.status === "OFF") counts.restDays++;
    if (day.status === "LEAVE") counts.leaveDays++;
    if (day.status === "REST_DAY_WORK" || (day.status === "HOLIDAY" && day.actualClockIn)) {
      counts.extraDays++;
      extraDates.push(ymdFromDayKey(day.date));
      extraItems.push({ date: ymdFromDayKey(day.date), kind: day.status === "HOLIDAY" ? "HOLIDAY" : "REST_DAY", open: !day.actualClockOut });
    }
    if (day.lateMinutes > 0) { counts.lateDays++; counts.lateMinutes += day.lateMinutes; }
  }

  // Overtime: under requests, approved and waiting minutes; otherwise recorded.
  const policy = overtimeRequestPolicy(settings);
  let overtimeApproved = 0;
  let overtimePending = 0;
  for (const day of days) {
    if (day.overtimeMinutes <= 0) continue;
    if (policy.active && shiftUsesRequests(policy, { scheduledEnd: day.scheduledEnd, actualClockOut: day.actualClockOut, date: day.date })) continue;
    if (day.overtimeMinutes >= policy.minMinutes) overtimeApproved += day.overtimeMinutes;
  }
  for (const request of overtimeRequests) {
    if (request.status === "APPROVED") overtimeApproved += request.approvedMinutes ?? 0;
    else overtimePending += request.proposedMinutes ?? 0;
  }

  const dayPay = profile ? dayPayFor(profile) : 0;
  const ruleOutcome = await employeeRuleOutcome({ companyId, employeeId, year, month, period, rules, dayPay, untilKey });
  const penaltyItems = ruleOutcome.hits.filter((hit) => hit.kind === "PENALTY").map((hit) => ({
    source: "RULE" as const,
    date: hit.date ? ymdFromDayKey(hit.date) : null,
    trigger: hit.trigger,
    occurrence: hit.occurrence,
    minutes: hit.minutes,
    warningOnly: hit.warningOnly,
    amount: showMoney ? hit.amount : null,
  }));
  const warningItems = warnings.map((w) => ({ source: "WARNING" as const, date: ymdFromDayKey(w.date), type: w.type, reason: w.reason, actionTaken: w.actionTaken }));

  let expected: null | { net: number; base: number; overtimePay: number; absenceDeduction: number; lateDeduction: number; ruleDeductions: number; ruleIncentives: number } = null;
  if (showMoney) {
    const line = await calculatePayrollLine(employeeId, companyId, year, month, undefined, undefined, period);
    expected = {
      net: line.netAmount,
      base: line.basePay,
      overtimePay: line.overtimePay,
      absenceDeduction: line.absenceDeduction,
      lateDeduction: line.lateDeduction,
      ruleDeductions: line.ruleDeductions,
      ruleIncentives: line.ruleIncentives,
    };
  }

  return NextResponse.json({
    month: monthParam,
    period: periodYmd(period),
    running,
    currency: settings?.currency ?? "EGP",
    showMoney,
    tiles: {
      attendance: { days: counts.attendance, lateDays: counts.lateDays, lateMinutes: counts.lateMinutes },
      absence: { days: counts.absence, dates: absenceDates },
      penalties: { count: penaltyItems.length + warningItems.length, items: [...penaltyItems, ...warningItems] },
      deductions: {
        count: penaltyItems.filter((p) => !p.warningOnly).length + counts.absence,
        amount: expected ? expected.absenceDeduction + expected.lateDeduction + expected.ruleDeductions : null,
      },
      // Recorded for the managers only when the company does not pay overtime.
      overtime: settings?.overtimeEnabled === false ? { approvedMinutes: 0, pendingMinutes: 0, requestsActive: false, tracked: false } : { tracked: true, approvedMinutes: overtimeApproved, pendingMinutes: overtimePending, requestsActive: policy.active },
      restDays: { days: counts.restDays },
      extraDays: { days: counts.extraDays, dates: extraDates, items: extraItems },
      permissions: {
        count: permissions.filter((p) => p.status !== "CANCELLED" && p.status !== "REJECTED").length,
        pending: permissions.filter((p) => p.status === "PENDING").length,
      },
    },
    incentives: showMoney ? ruleOutcome.incentives : null,
    expectedPay: expected,
  });
}

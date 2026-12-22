/** Loading company rules and applying them to one employee's month (database side). */
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { monthKeyBounds } from "@/lib/time/tenant-time";
import { evaluateAttendanceRules, type AttendanceRuleDef, type RuleOutcome } from "./attendance-rules";

export async function loadActiveAttendanceRules(companyId: string, client: Prisma.TransactionClient = db): Promise<AttendanceRuleDef[]> {
  const rows = await client.attendanceRule.findMany({ where: { companyId, active: true, effectiveFrom: { not: null } } });
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    trigger: row.trigger,
    minMinutes: row.minMinutes,
    maxMinutes: row.maxMinutes,
    fromOccurrence: Math.max(1, row.fromOccurrence),
    toOccurrence: row.toOccurrence,
    amountType: row.amountType,
    value: row.value,
    effectiveFrom: row.effectiveFrom!,
    active: row.active,
  }));
}

export async function employeeRuleOutcome(params: {
  companyId: string;
  employeeId: string;
  year: number;
  month: number;
  rules: AttendanceRuleDef[];
  dayPay: number;
  /** Count only days up to this key (the month so far); default the whole month. */
  untilKey?: Date;
  client?: Prisma.TransactionClient;
}): Promise<RuleOutcome> {
  if (params.rules.length === 0) return { hits: [], deductions: 0, incentives: 0, warnings: 0 };
  const client = params.client ?? db;
  const { start, end } = monthKeyBounds(params.year, params.month);
  const [service, suspensions] = await Promise.all([
    client.employee.findFirst({ where: { id: params.employeeId, companyId: params.companyId }, select: { endDate: true } }),
    client.investigation.findMany({ where: { companyId: params.companyId, employeeId: params.employeeId, suspendedFrom: { lte: end }, suspendedUntil: { gte: start } }, select: { suspendedFrom: true, suspendedUntil: true } }),
  ]);
  const recorded = await client.attendanceDay.findMany({
    where: { companyId: params.companyId, employeeId: params.employeeId, date: { gte: start, lte: params.untilKey && params.untilKey < end ? params.untilKey : end } },
    select: { date: true, status: true, lateMinutes: true, earlyLeaveMinutes: true, actualClockIn: true, actualClockOut: true },
  });
  // Days after the last working day, or covered by a paid suspension, break no rule.
  const days = recorded.filter((d) => !(service?.endDate && d.date > service.endDate) && !(d.status === "ABSENT" && suspensions.some((s) => s.suspendedFrom! <= d.date && s.suspendedUntil! >= d.date)));
  // A month still running cannot earn a perfect-attendance incentive yet.
  const rules = (params.untilKey && params.untilKey < end) || (service?.endDate && service.endDate < end) ? params.rules.filter((r) => r.trigger !== "PERFECT_ATTENDANCE") : params.rules;
  return evaluateAttendanceRules({ rules, days, dayPay: params.dayPay, monthStart: start });
}

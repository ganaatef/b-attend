/**
 * Company penalty / incentive rules inside payroll (local database only):
 * rules replace the per-minute late deduction, apply from their start day
 * only, and a company without rules keeps the same pay as before.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { calculatePayrollLine } from "@/lib/hr/payroll";
import { dayKeyFromYmd } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
let companyId: string;
let employeeId: string;

async function day(ymd: string, status: string, lateMinutes = 0) {
  await db.attendanceDay.create({
    data: {
      companyId, employeeId, date: dayKeyFromYmd(ymd), status: status as never, lateMinutes,
      actualClockIn: status === "ABSENT" ? null : new Date(`${ymd}T07:00:00Z`),
      actualClockOut: status === "ABSENT" ? null : new Date(`${ymd}T15:00:00Z`),
      workedMinutes: status === "ABSENT" ? 0 : 480,
    },
  });
}

beforeAll(async () => {
  companyId = (await db.tenant.create({
    data: { name: "rules", slug: `rules-${suffix}`, ownerEmail: `o-${suffix}@rules.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" },
  })).id;
  await db.companySettings.create({ data: { companyId, timezone: "Africa/Cairo" } });
  employeeId = (await db.employee.create({ data: { companyId, employeeCode: `R-${suffix}`, fullName: "Rules Tester", status: "ACTIVE" } })).id;
  await db.payrollProfile.create({ data: { companyId, employeeId, baseSalary: 6000, salaryType: "MONTHLY", lateDeductionRule: "2" } });
  await day("2026-03-02", "LATE", 20);
  await day("2026-03-03", "LATE", 20);
  await day("2026-03-10", "LATE", 20);
  await day("2026-03-11", "ON_TIME");
});

afterAll(async () => {
  if (companyId) {
    await db.attendanceRule.deleteMany({ where: { companyId } });
    await db.attendanceDay.deleteMany({ where: { companyId } });
    await db.payrollProfile.deleteMany({ where: { companyId } });
    await db.employee.deleteMany({ where: { companyId } });
    await db.companySettings.deleteMany({ where: { companyId } });
    await db.tenant.delete({ where: { id: companyId } });
  }
  await db.$disconnect();
});

describe("company rules in payroll", () => {
  it("without rules: the per-minute late deduction applies as before", async () => {
    const line = await calculatePayrollLine(employeeId, companyId, 2026, 3);
    expect(line.lateDeduction).toBe(60 * 2);
    expect(line.ruleDeductions).toBe(0);
    expect(line.ruleIncentives).toBe(0);
  });

  it("a switched-off rule changes nothing", async () => {
    await db.attendanceRule.create({ data: { companyId, kind: "PENALTY", trigger: "LATE", minMinutes: 15, maxMinutes: 30, fromOccurrence: 2, value: 0.25, active: false } });
    const line = await calculatePayrollLine(employeeId, companyId, 2026, 3);
    expect(line.lateDeduction).toBe(120);
    expect(line.ruleDeductions).toBe(0);
  });

  it("an active rule from 3 March: counts 3 and 10 March only, replaces the per-minute deduction", async () => {
    await db.attendanceRule.updateMany({ where: { companyId }, data: { active: true, effectiveFrom: dayKeyFromYmd("2026-03-03") } });
    const line = await calculatePayrollLine(employeeId, companyId, 2026, 3);
    expect(line.lateDeduction).toBe(0);
    // 3 March = 1st time (below fromOccurrence 2), 10 March = 2nd time → quarter of 200.
    expect(line.ruleDeductions).toBe(50);
    expect(line.notes).toContain("handled by the company's penalty rules");
  });

  it("net pay falls by the rule amount", async () => {
    const withRules = await calculatePayrollLine(employeeId, companyId, 2026, 3);
    await db.attendanceRule.updateMany({ where: { companyId }, data: { active: false } });
    const without = await calculatePayrollLine(employeeId, companyId, 2026, 3);
    // Without rules: 120 late deduction. With rules: 50. So pay with rules is 70 higher.
    expect(withRules.netAmount - without.netAmount).toBe(70);
  });
});

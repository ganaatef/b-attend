import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ profile: vi.fn(), attendance: vi.fn(), schedule: vi.fn(), adjustments: vi.fn(), rules: vi.fn(), advances: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    payrollProfile: { findFirst: mocks.profile },
    // Company work rules: none saved, so the Egyptian-law defaults apply.
    companySettings: { findUnique: async () => null },
    attendanceDay: { findMany: mocks.attendance },
    schedule: { findMany: mocks.schedule },
    // Still employed, never suspended.
    employee: { findFirst: async () => null },
    payrollRun: { findMany: async () => [] },
    investigation: { findMany: async () => [] },
    payrollAdjustment: { findMany: mocks.adjustments },
    attendanceRule: { findMany: async () => [] },
    payrollRuleSet: { findMany: mocks.rules },
    salaryAdvance: { findMany: mocks.advances },
  },
}));
import { calculatePayrollLine } from "@/lib/hr/payroll";

describe("statutory deductions in net pay", () => {
  beforeEach(() => {
    mocks.attendance.mockResolvedValue([]);
    mocks.schedule.mockResolvedValue([]);
    mocks.adjustments.mockResolvedValue([]);
    mocks.rules.mockResolvedValue([]);
    mocks.advances.mockResolvedValue([]);
  });
  it("off by default: net unchanged, no accountant flag", async () => {
    mocks.profile.mockResolvedValue({ salaryType: "MONTHLY", baseSalary: 10000, overtimeRateMultiplier: 1.5 });
    const r = await calculatePayrollLine("e", "c", 2026, 6, "run");
    expect(r.netAmount).toBe(10000);
    expect(r.needsAccountant).toBe(false);
  });
  it("enabled: 10,000 salary -> insurance 1100, tax on 8900, martyrs 5, flagged", async () => {
    mocks.profile.mockResolvedValue({ salaryType: "MONTHLY", baseSalary: 10000, overtimeRateMultiplier: 1.5, statutoryEnabled: true, insuranceEnrolled: true });
    const r = await calculatePayrollLine("e", "c", 2026, 6, "run");
    // taxable annual = 8900*12-20000 = 86800 -> 86800: 1500+2250+(86800-70000)*0.2=3360 => 7110/12=592.5 -> 593
    expect(r.insuranceEmployee).toBe(1100);
    expect(r.insuranceEmployer).toBe(1875);
    expect(r.incomeTax).toBe(593);
    expect(r.martyrsFund).toBe(5);
    expect(r.netAmount).toBe(10000 - 1100 - 593 - 5);
    expect(r.needsAccountant).toBe(true);
  });
});

describe("overtime tiers follow the same switch", () => {
  const day = { date: new Date("2026-06-01T00:00:00+03:00"), status: "OVERTIME", workedMinutes: 600, overtimeMinutes: 120, lateMinutes: 0, earlyLeaveMinutes: 0, scheduledEnd: new Date("2026-06-01T14:00:00Z"), actualClockOut: null };
  beforeEach(() => {
    mocks.attendance.mockResolvedValue([day]);
    mocks.schedule.mockResolvedValue([]);
    mocks.adjustments.mockResolvedValue([]);
    mocks.rules.mockResolvedValue([]);
  });
  it("flag off: legacy multiplier (6000/30/8=25 x2h x1.5 = 75)", async () => {
    mocks.profile.mockResolvedValue({ salaryType: "MONTHLY", baseSalary: 6000, overtimeRateMultiplier: 1.5 });
    expect((await calculatePayrollLine("e", "c", 2026, 6, "run")).overtimePay).toBe(75);
  });
  it("flag on: tiers (25 x2h x1.35 = 68 rounded)", async () => {
    mocks.profile.mockResolvedValue({ salaryType: "MONTHLY", baseSalary: 6000, overtimeRateMultiplier: 1.5, statutoryEnabled: true });
    expect((await calculatePayrollLine("e", "c", 2026, 6, "run")).overtimePay).toBe(68);
  });
});

describe("salary advances in net pay", () => {
  beforeEach(() => {
    mocks.attendance.mockResolvedValue([]);
    mocks.schedule.mockResolvedValue([]);
    mocks.adjustments.mockResolvedValue([]);
    mocks.rules.mockResolvedValue([]);
    mocks.advances.mockReset();
  });

  it("comes off net pay after statutory deductions and leaves tax unchanged", async () => {
    mocks.profile.mockResolvedValue({ salaryType: "MONTHLY", baseSalary: 10000, overtimeRateMultiplier: 1.5, statutoryEnabled: true, insuranceEnrolled: true });
    mocks.advances.mockResolvedValue([{ amount: 1500 }, { amount: 500 }]);
    const r = await calculatePayrollLine("e", "c", 2026, 6, "run");
    expect(mocks.advances).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ deductInPayrollRunId: "run", status: "DEDUCTED" }) }));
    expect(r.advanceDeduction).toBe(2000);
    expect(r.grossDeductions).toBe(2000);
    expect(r.incomeTax).toBe(593);
    expect(r.insuranceEmployee).toBe(1100);
    expect(r.netAmount).toBe(10000 - 1100 - 593 - 5 - 2000);
    expect(r.notes).toContain("Salary advance deduction: 2000 (2 advances)");
  });

  it("is not read without a payroll run", async () => {
    mocks.profile.mockResolvedValue({ salaryType: "MONTHLY", baseSalary: 10000, overtimeRateMultiplier: 1.5 });
    const r = await calculatePayrollLine("e", "c", 2026, 6);
    expect(mocks.advances).not.toHaveBeenCalled();
    expect(r.advanceDeduction).toBe(0);
    expect(r.netAmount).toBe(10000);
  });
});

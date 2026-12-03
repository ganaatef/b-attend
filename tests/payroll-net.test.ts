import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ profile: vi.fn(), attendance: vi.fn(), schedule: vi.fn(), adjustments: vi.fn(), rules: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    payrollProfile: { findFirst: mocks.profile },
    attendanceDay: { findMany: mocks.attendance },
    schedule: { findMany: mocks.schedule },
    payrollAdjustment: { findMany: mocks.adjustments },
    payrollRuleSet: { findMany: mocks.rules },
  },
}));
import { calculatePayrollLine } from "@/lib/hr/payroll";

describe("statutory deductions in net pay", () => {
  beforeEach(() => {
    mocks.attendance.mockResolvedValue([]);
    mocks.schedule.mockResolvedValue([]);
    mocks.adjustments.mockResolvedValue([]);
    mocks.rules.mockResolvedValue([]);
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

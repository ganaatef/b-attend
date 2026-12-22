import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  profile: vi.fn(),
  attendance: vi.fn(),
  schedule: vi.fn(),
  adjustments: vi.fn(),
  advances: vi.fn(),
}));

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
    salaryAdvance: { findMany: mocks.advances },
  },
}));

import { aggregateAdjustments, calculatePayrollLine } from "@/lib/hr/payroll";

describe("payroll adjustments reach net pay", () => {
  beforeEach(() => {
    mocks.profile.mockResolvedValue({ salaryType: "MONTHLY", baseSalary: 3000, overtimeRateMultiplier: 1.5, lateDeductionRule: "0" });
    mocks.attendance.mockResolvedValue([]);
    mocks.schedule.mockResolvedValue([]);
    mocks.adjustments.mockReset();
    mocks.advances.mockResolvedValue([]);
  });

  it("aggregates only approved adjustments", () => {
    expect(
      aggregateAdjustments([
        { type: "BONUS", amount: 200, status: "APPROVED" },
        { type: "PENALTY", amount: 50, status: "APPROVED" },
        { type: "BONUS", amount: 999, status: "PENDING" },
      ])
    ).toEqual({ additions: 200, deductions: 50 });
  });

  it("adds bonuses and subtracts penalties from net when a run id is given", async () => {
    mocks.adjustments.mockResolvedValue([
      { type: "BONUS", amount: 200, status: "APPROVED" },
      { type: "PENALTY", amount: 50, status: "APPROVED" },
    ]);
    const r = await calculatePayrollLine("e1", "c1", 2026, 12, "run1");
    expect(r.grossAdditions).toBe(200);
    expect(r.grossDeductions).toBe(50);
    expect(r.netAmount).toBe(r.basePay + r.overtimePay + 200 - 50 - r.absenceDeduction - r.lateDeduction);
    expect(mocks.adjustments).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ payrollRunId: "run1", status: "APPROVED" }) }));
  });

  it("applies no adjustments without a run id", async () => {
    const r = await calculatePayrollLine("e1", "c1", 2026, 12);
    expect(r.grossAdditions).toBe(0);
    expect(mocks.adjustments).not.toHaveBeenCalled();
  });
});

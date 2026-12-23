import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, payrollMonthStart, resolveRule, type RuleRow } from "@/lib/hr/payroll-rules";

describe("effective-dated payroll rules", () => {
  it("resolves the 2026 insurance limits for a 2026 month", () => {
    const r = resolveRule(DEFAULT_RULES, "social_insurance", payrollMonthStart(2026, 12));
    expect(r?.value.minInsurableWage).toBe(2700);
    expect(r?.value.maxInsurableWage).toBe(16700);
    expect(r?.verifiedByAccountant).toBe(false);
  });
  it("returns null before any rule is effective", () => {
    expect(resolveRule(DEFAULT_RULES, "income_tax", payrollMonthStart(2025, 6))).toBeNull();
  });
  it("a later row takes over without code changes (Jan 2027 step-up)", () => {
    const next: RuleRow = {
      key: "social_insurance",
      effectiveFrom: new Date("2027-01-01T00:00:00Z"),
      value: { minInsurableWage: 3000, maxInsurableWage: 18000, employeeRate: 0.115, employerRate: 0.1875 },
      source: "test",
      verifiedByAccountant: true,
    };
    const rows = [...DEFAULT_RULES.filter((r) => r.effectiveFrom < next.effectiveFrom), next];
    expect(resolveRule(rows, "social_insurance", payrollMonthStart(2026, 12))?.value.maxInsurableWage).toBe(16700);
    expect(resolveRule(rows, "social_insurance", payrollMonthStart(2027, 1))?.value.maxInsurableWage).toBe(18000);
  });
  it("respects effectiveTo", () => {
    const rows: RuleRow[] = [{ ...DEFAULT_RULES[0], effectiveTo: new Date("2026-07-01T00:00:00Z") }];
    expect(resolveRule(rows, "social_insurance", payrollMonthStart(2026, 7))).toBeNull();
    expect(resolveRule(rows, "social_insurance", payrollMonthStart(2026, 6))).not.toBeNull();
  });
});

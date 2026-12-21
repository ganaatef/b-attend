import { describe, expect, it } from "vitest";
import { computeCompanyStatutory, DEFAULT_STATUTORY_CONFIG, statutoryConfigFrom, type StatutoryConfig } from "@/lib/hr/statutory-config";

const on = (over: Partial<StatutoryConfig> = {}): StatutoryConfig => ({
  ...DEFAULT_STATUTORY_CONFIG,
  insurance: { ...DEFAULT_STATUTORY_CONFIG.insurance, enabled: true },
  tax: { ...DEFAULT_STATUTORY_CONFIG.tax, enabled: true },
  martyrs: { ...DEFAULT_STATUTORY_CONFIG.martyrs, enabled: true },
  confirmedAt: "2026-12-22T00:00:00.000Z",
  confirmedByName: "HR",
  ...over,
});

describe("company statutory setup", () => {
  it("deducts insurance, tax and martyrs fund from the employee by default", () => {
    const r = computeCompanyStatutory({ config: on(), grossEarnings: 10000, insurableWage: 8000, insuranceEnrolled: true, borneByOverride: null });
    expect(r.insuranceEmployee).toBe(880); // 8000 × 11%
    expect(r.insuranceEmployer).toBe(1500); // 8000 × 18.75%
    expect(r.martyrsFund).toBe(5); // 10000 × 0.05%
    expect(r.incomeTax).toBeGreaterThan(0);
    expect(r.companyPaid).toBe(0);
    expect(r.deductedFromEmployee).toBe(r.insuranceEmployee + r.incomeTax + r.martyrsFund);
    expect(r.needsReview).toBe(false);
  });

  it("the company can pay the employee's share instead; amounts owed stay the same", () => {
    const config = on({ tax: { ...on().tax, borneBy: "COMPANY" }, insurance: { ...on().insurance, borneBy: "COMPANY" } });
    const r = computeCompanyStatutory({ config, grossEarnings: 10000, insurableWage: 8000, insuranceEnrolled: true, borneByOverride: null });
    expect(r.insuranceEmployee).toBe(880);
    expect(r.companyPaid).toBe(880 + r.incomeTax);
    expect(r.deductedFromEmployee).toBe(r.martyrsFund);
  });

  it("an employee's own setting overrides the company default", () => {
    const r = computeCompanyStatutory({ config: on(), grossEarnings: 10000, insurableWage: 8000, insuranceEnrolled: true, borneByOverride: "COMPANY" });
    expect(r.deductedFromEmployee).toBe(0);
    expect(r.companyPaid).toBe(r.insuranceEmployee + r.incomeTax + r.martyrsFund);
  });

  it("clamps the insurable wage to the company limits and skips insurance for non-enrolled staff", () => {
    const low = computeCompanyStatutory({ config: on(), grossEarnings: 3000, insurableWage: 1000, insuranceEnrolled: true, borneByOverride: null });
    expect(low.insuranceEmployee).toBe(Math.round(DEFAULT_STATUTORY_CONFIG.insurance.minWage * 0.11));
    const none = computeCompanyStatutory({ config: on(), grossEarnings: 3000, insurableWage: 3000, insuranceEnrolled: false, borneByOverride: null });
    expect(none.insuranceEmployee).toBe(0);
    expect(none.insuranceEmployer).toBe(0);
  });

  it("no tax below the exemption, and unconfirmed figures are flagged for review", () => {
    const r = computeCompanyStatutory({ config: { ...on(), confirmedAt: null }, grossEarnings: 2000, insurableWage: 2700, insuranceEnrolled: true, borneByOverride: null });
    expect(r.incomeTax).toBe(0);
    expect(r.needsReview).toBe(true);
  });

  it("falls back to the default (all off) for a missing or broken saved setup", () => {
    expect(statutoryConfigFrom(null).insurance.enabled).toBe(false);
    expect(statutoryConfigFrom("{bad json").tax.enabled).toBe(false);
  });
});

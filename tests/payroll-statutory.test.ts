import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, resolveRule } from "@/lib/hr/payroll-rules";
import { calcIncomeTax, calcMartyrsFund, calcOvertime, calcSocialInsurance } from "@/lib/hr/payroll-statutory";

const at = new Date("2026-06-01T00:00:00Z");
const si = resolveRule(DEFAULT_RULES, "social_insurance", at)!.value;
const tx = resolveRule(DEFAULT_RULES, "income_tax", at)!.value;
const mf = resolveRule(DEFAULT_RULES, "martyrs_fund", at)!.value;
const ot = resolveRule(DEFAULT_RULES, "overtime", at)!.value;

describe("statutory calculators", () => {
  it("insurance 10,000 wage: 1,100 employee / 1,875 employer", () => {
    const r = calcSocialInsurance(10000, true, si);
    expect(r.employee).toBe(1100); expect(r.employer).toBe(1875);
  });
  it("insurance clamps to min and max", () => {
    expect(calcSocialInsurance(1000, true, si).clamped).toBe("MIN");
    expect(calcSocialInsurance(30000, true, si).insurableWage).toBe(16700);
  });
  it("not enrolled pays nothing", () => {
    expect(calcSocialInsurance(10000, false, si).employee).toBe(0);
  });
  it("tax: 10,000 monthly taxable -> annual 120,000-20,000=100,000", () => {
    // 0-40k @0, 40-55k @10% =1500, 55-70k @15% =2250, 70-100k @20% =6000 => 9750
    const r = calcIncomeTax(10000, tx);
    expect(r.annualTax).toBe(9750); expect(r.monthlyTax).toBe(812.5);
  });
  it("tax: low income is zero", () => { expect(calcIncomeTax(3000, tx).monthlyTax).toBe(0); });
  it("tax: flags taper above 600k", () => { expect(calcIncomeTax(60000, tx).needsAccountant).toBe(true); });
  it("martyrs fund 0.05%", () => { expect(calcMartyrsFund(10000, mf)).toBe(5); });
  it("overtime tiers: 6000 wage, hourly 25", () => {
    const r = calcOvertime(6000, { day: 2, night: 1, restDay: 1 }, ot);
    expect(r.pay).toBe(25 * (2 * 1.35 + 1.7 + 2));
  });
});

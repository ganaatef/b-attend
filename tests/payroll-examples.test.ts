import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, resolveRule } from "@/lib/hr/payroll-rules";
import { calcOvertime, computeStatutory } from "@/lib/hr/payroll-statutory";

// Hand-computed examples from docs/payroll-accountant-examples.ar.md. Keep the two in sync.
const at = new Date("2026-12-01T00:00:00Z");
const v = (k: any) => resolveRule(DEFAULT_RULES, k, at)!;
const rules = {
  insurance: { value: v("social_insurance").value as any, verified: false },
  tax: { value: v("income_tax").value as any, verified: false },
  martyrs: { value: v("martyrs_fund").value as any, verified: false },
};
const net = (gross: number, ins: number) => {
  const s = computeStatutory(gross, ins, true, rules);
  return { s, net: gross - s.insuranceEmployee - s.incomeTax - s.martyrsFund };
};

describe("accountant worked examples", () => {
  it("A simple: 8,000", () => {
    const { s, net: n } = net(8000, 8000);
    expect([s.insuranceEmployee, s.insuranceEmployer, s.incomeTax, s.martyrsFund, n]).toEqual([880, 1500, 256, 4, 6860]);
  });
  it("B overtime: 6,000 + 2h day + 1h night + 4h Friday", () => {
    const ot = calcOvertime(6000, { day: 2, night: 1, restDay: 4 }, v("overtime").value as any).pay;
    expect(ot).toBe(310);
    const { s, net: n } = net(6000 + ot, 6000);
    expect([s.insuranceEmployee, s.insuranceEmployer, s.incomeTax, s.martyrsFund, n]).toEqual([660, 1125, 65, 3, 5582]);
  });
  it("C absence: 9,000, 2 absent days (-600)", () => {
    const { s, net: n } = net(9000 - 600, 9000);
    expect([s.insuranceEmployee, s.insuranceEmployer, s.incomeTax, s.martyrsFund, n]).toEqual([990, 1688, 299, 4, 7107]);
  });
  it("D different insurable wage: 12,000 salary, 7,000 insurable", () => {
    const { s, net: n } = net(12000, 7000);
    expect([s.insuranceEmployee, s.insuranceEmployer, s.incomeTax, s.martyrsFund, n]).toEqual([770, 1313, 1059, 6, 10165]);
  });
  it("E above insurance ceiling: 20,000", () => {
    const { s, net: n } = net(20000, 20000);
    expect([s.insuranceEmployee, s.insuranceEmployer, s.incomeTax, s.martyrsFund, n]).toEqual([1837, 3131, 2445, 10, 15708]);
  });
});

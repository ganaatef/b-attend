import { describe, expect, it } from "vitest";
import {
  checkAdvanceAmount,
  deductMonthInputValue,
  defaultDeductMonth,
  isDueInPayrollMonth,
  monthStartKey,
  monthlySalaryBasis,
  parseDeductMonth,
  sumAdvanceDeductions,
} from "@/lib/hr/salary-advance-rules";

describe("deduct month", () => {
  it("defaults to the month after approval, across the year end", () => {
    expect(defaultDeductMonth("2026-12-20").toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(defaultDeductMonth("2026-03-31").toISOString()).toBe("2026-04-01T00:00:00.000Z");
  });

  it("reads and writes <input type=month> values", () => {
    expect(parseDeductMonth("2027-02")?.toISOString()).toBe("2027-02-01T00:00:00.000Z");
    expect(parseDeductMonth("2027-13")).toBeNull();
    expect(parseDeductMonth("Feb 2027")).toBeNull();
    expect(parseDeductMonth(null)).toBeNull();
    expect(deductMonthInputValue(monthStartKey(2027, 2))).toBe("2027-02");
  });

  it("is due in its own month's run and any later one, not an earlier one", () => {
    const jan = monthStartKey(2027, 1);
    expect(isDueInPayrollMonth(jan, 2027, 1)).toBe(true);
    expect(isDueInPayrollMonth(jan, 2027, 3)).toBe(true);
    expect(isDueInPayrollMonth(jan, 2026, 12)).toBe(false);
    expect(isDueInPayrollMonth(null, 2026, 12)).toBe(true);
  });
});

describe("advance limit", () => {
  it("measures against the monthly salary from the payroll profile", () => {
    expect(monthlySalaryBasis({ salaryType: "MONTHLY", baseSalary: 6000 })).toBe(6000);
    expect(monthlySalaryBasis({ salaryType: "DAILY", baseSalary: 0, dailyRate: 250 })).toBe(7500);
    expect(monthlySalaryBasis({ salaryType: "HOURLY", baseSalary: 0, hourlyRate: 40 })).toBe(9600);
    expect(monthlySalaryBasis({ salaryType: "MONTHLY", baseSalary: 0 })).toBeNull();
    expect(monthlySalaryBasis({ salaryType: "MONTHLY", baseSalary: 6000, active: false })).toBeNull();
    expect(monthlySalaryBasis(null)).toBeNull();
  });

  it("accepts up to the salary minus what is still outstanding", () => {
    expect(checkAdvanceAmount(6000, 6000)).toEqual({ ok: true, maxAmount: 6000 });
    expect(checkAdvanceAmount(6001, 6000)).toEqual({ ok: false, code: "ADVANCE_ABOVE_LIMIT", maxAmount: 6000 });
    expect(checkAdvanceAmount(2500, 6000, 4000)).toEqual({ ok: false, code: "ADVANCE_ABOVE_LIMIT", maxAmount: 2000 });
    expect(checkAdvanceAmount(2000, 6000, 4000)).toEqual({ ok: true, maxAmount: 2000 });
  });

  it("allows any sensible amount when no salary is on file", () => {
    expect(checkAdvanceAmount(20000, null)).toEqual({ ok: true, maxAmount: null });
  });

  it("refuses zero, negative and fractional amounts", () => {
    for (const amount of [0, -100, 10.5]) {
      expect(checkAdvanceAmount(amount, 6000)).toMatchObject({ ok: false, code: "INVALID_AMOUNT" });
    }
  });
});

describe("advance deduction", () => {
  it("adds up the advances a payroll line recovers", () => {
    expect(sumAdvanceDeductions([])).toBe(0);
    expect(sumAdvanceDeductions([{ amount: 1500 }, { amount: 500 }])).toBe(2000);
  });
});

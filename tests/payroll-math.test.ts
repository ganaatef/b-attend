import { describe, expect, it } from "vitest";
import { calculateAbsenceDeduction, calculateBasePay, calculateLateDeduction, calculateOvertimePay } from "@/lib/hr/payroll";

const summary = { employeeId: "e", scheduledDays: 26, presentDays: 20, absentDays: 2, leaveDays: 0, offDays: 4, workedHours: 160, overtimeHours: 4, lateMinutes: 30, earlyLeaveMinutes: 0 };

describe("payroll math", () => {
  it("does not round the hourly rate before multiplying (3000/30/8 = 12.5)", () => {
    // 4h x 12.5 x 1.5 = 75 (a rounded 13 rate would give 78)
    expect(calculateOvertimePay({ salaryType: "MONTHLY", baseSalary: 3000, overtimeRateMultiplier: 1.5 }, 4, [])).toBe(75);
  });
  it("uses the daily rate for daily-paid overtime", () => {
    // daily 400 -> 50/h; 4h x 50 x 1.5 = 300, even when baseSalary is 0
    expect(calculateOvertimePay({ salaryType: "DAILY", baseSalary: 0, dailyRate: 400, overtimeRateMultiplier: 1.5 }, 4, [])).toBe(300);
  });
  it("computes daily and hourly base pay from unrounded defaults", () => {
    expect(calculateBasePay({ salaryType: "DAILY", baseSalary: 3100, dailyRate: null }, summary, [])).toBe(Math.round(20 * 3100 / 30));
    expect(calculateBasePay({ salaryType: "HOURLY", baseSalary: 3000, hourlyRate: null }, summary, [])).toBe(2000);
  });
  it("deducts absence from monthly salary only", () => {
    expect(calculateAbsenceDeduction({ salaryType: "MONTHLY", baseSalary: 3100 }, 2, [])).toBe(207);
    expect(calculateAbsenceDeduction({ salaryType: "DAILY", baseSalary: 3100 }, 2, [])).toBe(0);
  });
  it("ignores a negative late-deduction rule so it can never add pay", () => {
    expect(calculateLateDeduction({ lateDeductionRule: "-5" }, 30, [])).toBe(0);
    expect(calculateLateDeduction({ lateDeductionRule: "2" }, 30, [])).toBe(60);
  });
});

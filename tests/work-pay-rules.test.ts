import { describe, expect, it } from "vitest";

import {
  applyCompanyOvertimeRule,
  companyPayRulesFrom,
  DEFAULT_COMPANY_PAY_RULES,
  eligibleOvertimeDays,
  overtimeHourlyRate,
  premiumWorkPay,
} from "@/lib/hr/work-pay-rules";
import { DEFAULT_RULES, type OvertimeRule } from "@/lib/hr/payroll-rules";
import { calcOvertime, classifyOvertimeDay, sumOvertime } from "@/lib/hr/payroll-statutory";
import { baseSummaryForPay, type AttendanceSummary } from "@/lib/hr/payroll";

const statutory = DEFAULT_RULES.find((r) => r.key === "overtime")!.value as OvertimeRule;

describe("company pay rules", () => {
  it("default to Egyptian-law values and read saved settings", () => {
    expect(companyPayRulesFrom(null)).toEqual(DEFAULT_COMPANY_PAY_RULES);
    expect(companyPayRulesFrom({ holidayWorkRate: 3, overtimeEnabled: false })).toMatchObject({ holidayWorkRate: 3, overtimeEnabled: false, dayOvertimeRate: 1.35 });
  });

  it("drops days whose extra time is under the minimum, and all days when overtime is off", () => {
    const days = [{ overtimeMinutes: 20 }, { overtimeMinutes: 30 }, { overtimeMinutes: 90 }];
    expect(eligibleOvertimeDays(days, DEFAULT_COMPANY_PAY_RULES).map((d) => d.overtimeMinutes)).toEqual([30, 90]);
    expect(eligibleOvertimeDays(days, { ...DEFAULT_COMPANY_PAY_RULES, overtimeMinMinutes: 0 })).toHaveLength(3);
    expect(eligibleOvertimeDays(days, { ...DEFAULT_COMPANY_PAY_RULES, overtimeEnabled: false })).toEqual([]);
  });

  it("company day/night rates replace the statutory multipliers; a scheduled Friday is a working day", () => {
    const rule = applyCompanyOvertimeRule(statutory, { ...DEFAULT_COMPANY_PAY_RULES, dayOvertimeRate: 1.5, nightOvertimeRate: 2 });
    expect(rule.dayMultiplier).toBe(1.5);
    expect(rule.nightMultiplier).toBe(2);
    expect(rule.maxHoursPerDay).toBe(statutory.maxHoursPerDay);
    // 2026-12-25 is a Friday; 2h overtime ending 17:00 Cairo (day tier).
    const day = { date: new Date("2026-12-25T00:00:00Z"), status: "OVERTIME", workedMinutes: 600, overtimeMinutes: 120, scheduledEnd: new Date("2026-12-25T15:00:00Z") };
    const tiers = sumOvertime([classifyOvertimeDay(day, rule)]);
    expect(tiers).toMatchObject({ day: 2, night: 0, restDay: 0 });
    // 6000 / 30 / 8 = 25 per hour; 2h x 25 x 1.5 = 75.
    expect(calcOvertime(6000, tiers, rule).pay).toBe(75);
  });

  it("derives the hourly wage the same way overtime always has", () => {
    expect(overtimeHourlyRate({ salaryType: "MONTHLY", baseSalary: 7200 })).toBe(30);
    expect(overtimeHourlyRate({ salaryType: "DAILY", baseSalary: 0, dailyRate: 400 })).toBe(50);
    expect(overtimeHourlyRate({ salaryType: "HOURLY", baseSalary: 0, hourlyRate: 45 })).toBe(45);
  });

  it("pays rest-day and holiday work at the company rates, or owes days off instead", () => {
    const input = { hourlyRate: 30, restDayMinutes: 480, restDays: 1, holidayMinutes: 360, holidayDays: 1 };
    expect(premiumWorkPay(input, DEFAULT_COMPANY_PAY_RULES)).toEqual({ restDayPay: 480, holidayPay: 360, restDayCompDays: 0, holidayCompDays: 0 });
    expect(premiumWorkPay(input, { ...DEFAULT_COMPANY_PAY_RULES, restDayCompensation: "COMP_DAY", holidayWorkRate: 3 }))
      .toEqual({ restDayPay: 0, holidayPay: 540, restDayCompDays: 1, holidayCompDays: 0 });
  });

  it("daily/hourly base pay leaves out premium-paid days, but counts comp-day days as worked", () => {
    const summary: AttendanceSummary = {
      employeeId: "e", scheduledDays: 20, presentDays: 20, absentDays: 0, leaveDays: 0, offDays: 4,
      workedHours: 168, overtimeHours: 0, lateMinutes: 0, earlyLeaveMinutes: 0,
      restDayWorkDays: 1, restDayWorkMinutes: 480, holidayWorkDays: 0, holidayWorkMinutes: 0,
    };
    expect(baseSummaryForPay(summary, DEFAULT_COMPANY_PAY_RULES)).toMatchObject({ presentDays: 20, workedHours: 160 });
    expect(baseSummaryForPay(summary, { ...DEFAULT_COMPANY_PAY_RULES, restDayCompensation: "COMP_DAY" })).toMatchObject({ presentDays: 21, workedHours: 168 });
  });
});

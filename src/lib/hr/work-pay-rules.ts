/**
 * Company overtime and holiday-work pay rules (pure, no database).
 *
 * Each company sets its own rules in CompanySettings; defaults follow the
 * Egyptian Labour Law (day overtime x1.35, night x1.70, rest-day and public
 * holiday work x2). The statutory payroll rule set (payroll-rules.ts) still
 * supplies the hours basis, the night window and the daily cap; the company's
 * day/night rates replace the rule's multipliers.
 */

import type { OvertimeRule } from "./payroll-rules";
import type { OvertimeDayInput } from "./payroll-statutory";

export type WorkCompensation = "NONE" | "COMP_DAY";

export interface CompanyPayRules {
  overtimeEnabled: boolean;
  /** Daily extra minutes below this are not overtime. */
  overtimeMinMinutes: number;
  dayOvertimeRate: number;
  nightOvertimeRate: number;
  restDayWorkRate: number;
  restDayCompensation: WorkCompensation;
  holidayWorkRate: number;
  holidayCompensation: WorkCompensation;
}

export const DEFAULT_COMPANY_PAY_RULES: CompanyPayRules = {
  overtimeEnabled: true,
  overtimeMinMinutes: 30,
  dayOvertimeRate: 1.35,
  nightOvertimeRate: 1.7,
  restDayWorkRate: 2,
  restDayCompensation: "NONE",
  holidayWorkRate: 2,
  holidayCompensation: "NONE",
};

/** The company's rules from its settings row; defaults for anything missing. */
export function companyPayRulesFrom(settings: Partial<CompanyPayRules> | null | undefined): CompanyPayRules {
  const out = { ...DEFAULT_COMPANY_PAY_RULES };
  if (!settings) return out;
  for (const key of Object.keys(out) as (keyof CompanyPayRules)[]) {
    const value = settings[key];
    if (value !== undefined && value !== null) (out as Record<string, unknown>)[key] = value;
  }
  return out;
}

/**
 * The statutory overtime rule with the company's day/night rates. The weekly
 * rest weekday is switched off: rest-day work is now recorded per employee
 * (REST_DAY_WORK days) and paid by the company's rest-day rule, so a scheduled
 * Friday shift is an ordinary working day.
 */
export function applyCompanyOvertimeRule(rule: OvertimeRule, company: CompanyPayRules): OvertimeRule {
  return { ...rule, dayMultiplier: company.dayOvertimeRate, nightMultiplier: company.nightOvertimeRate, restWeekday: -1 };
}

/** Days whose extra minutes reach the company's minimum (shorter extra time is not overtime). */
export function eligibleOvertimeDays<T extends Pick<OvertimeDayInput, "overtimeMinutes">>(days: T[], company: CompanyPayRules): T[] {
  if (!company.overtimeEnabled) return [];
  return days.filter((d) => d.overtimeMinutes > 0 && d.overtimeMinutes >= Math.max(0, company.overtimeMinMinutes));
}

/** Hourly wage used for overtime and premium work, derived as overtime always has been. */
export function overtimeHourlyRate(
  profile: { salaryType: string; baseSalary: number; dailyRate?: number | null; hourlyRate?: number | null },
  dailyHours = 8,
): number {
  const hours = dailyHours > 0 ? dailyHours : 8;
  switch (profile.salaryType) {
    case "MONTHLY": return profile.baseSalary / 30 / hours;
    case "DAILY": return (profile.dailyRate ?? profile.baseSalary / 30) / hours;
    case "HOURLY": return profile.hourlyRate ?? profile.baseSalary / 30 / 8;
    default: return 0;
  }
}

export interface PremiumWorkInput {
  hourlyRate: number;
  restDayMinutes: number;
  restDays: number;
  holidayMinutes: number;
  holidayDays: number;
}

export interface PremiumWorkPay {
  restDayPay: number;
  holidayPay: number;
  /** Compensatory days off owed instead of pay (COMP_DAY rules). */
  restDayCompDays: number;
  holidayCompDays: number;
}

/**
 * Pay for work on weekly days off and public holidays: minutes x hourly wage x
 * the company's rate, or no premium and a compensatory day off per day worked
 * when the company compensates with a day off.
 */
export function premiumWorkPay(input: PremiumWorkInput, company: CompanyPayRules): PremiumWorkPay {
  const pay = (minutes: number, rate: number) => Math.round((minutes / 60) * input.hourlyRate * rate);
  const restComp = company.restDayCompensation === "COMP_DAY";
  const holidayComp = company.holidayCompensation === "COMP_DAY";
  return {
    restDayPay: restComp ? 0 : pay(input.restDayMinutes, company.restDayWorkRate),
    holidayPay: holidayComp ? 0 : pay(input.holidayMinutes, company.holidayWorkRate),
    restDayCompDays: restComp ? input.restDays : 0,
    holidayCompDays: holidayComp ? input.holidayDays : 0,
  };
}

/** Bounds the settings form enforces. */
export const PAY_RULE_LIMITS = {
  rateMin: 1,
  rateMax: 5,
  minMinutesMax: 240,
} as const;

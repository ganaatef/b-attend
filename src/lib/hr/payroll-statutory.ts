/**
 * Pure statutory calculators (no DB). Rule values come from payroll-rules.ts.
 * All results stay UNVERIFIED until the accountant signs off the rule rows.
 */
import type { IncomeTaxRule, MartyrsFundRule, OvertimeRule, SocialInsuranceRule } from "./payroll-rules";

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface InsuranceResult {
  insurableWage: number;
  employee: number;
  employer: number;
  clamped: "MIN" | "MAX" | null;
}

/** Employee/employer social insurance on the insurable wage, clamped to the legal min/max. */
export function calcSocialInsurance(insurableWage: number, enrolled: boolean, rule: SocialInsuranceRule): InsuranceResult {
  if (!enrolled || insurableWage <= 0) return { insurableWage: 0, employee: 0, employer: 0, clamped: null };
  let w = insurableWage;
  let clamped: InsuranceResult["clamped"] = null;
  if (w < rule.minInsurableWage) { w = rule.minInsurableWage; clamped = "MIN"; }
  if (w > rule.maxInsurableWage) { w = rule.maxInsurableWage; clamped = "MAX"; }
  return { insurableWage: w, employee: r2(w * rule.employeeRate), employer: r2(w * rule.employerRate), clamped };
}

export interface TaxResult {
  monthlyTax: number;
  annualTaxable: number;
  annualTax: number;
  needsAccountant: boolean;
}

/**
 * Monthly income tax: annualize (taxable monthly x 12), subtract the personal exemption,
 * round down, apply progressive brackets, divide by 12.
 * Taper above taperThresholdAnnual is NOT implemented: flagged for the accountant.
 */
export function calcIncomeTax(monthlyTaxable: number, rule: IncomeTaxRule): TaxResult {
  const annual = Math.max(0, monthlyTaxable * 12 - rule.annualPersonalExemption);
  const taxable = Math.floor(annual / rule.roundDownTo) * rule.roundDownTo;
  let tax = 0;
  let lower = 0;
  for (const b of rule.brackets) {
    const upper = b.upTo ?? Infinity;
    if (taxable > lower) tax += (Math.min(taxable, upper) - lower) * b.rate;
    lower = upper;
    if (taxable <= upper) break;
  }
  const taper = rule.taperThresholdAnnual != null && monthlyTaxable * 12 > rule.taperThresholdAnnual;
  return { monthlyTax: r2(tax / 12), annualTaxable: taxable, annualTax: r2(tax), needsAccountant: taper };
}

export function calcMartyrsFund(base: number, rule: MartyrsFundRule): number {
  return r2(Math.max(0, base) * rule.employeeRate);
}

export interface OvertimeHours { day: number; night: number; restDay: number }
export interface OvertimeResult { pay: number; totalHours: number }

/** Overtime pay by tier. Hourly rate = monthly wage / 30 / dailyHours. The daily 12h cap needs per-day data and is NOT applied here yet. */
export function calcOvertime(monthlyWage: number, hours: OvertimeHours, rule: OvertimeRule): OvertimeResult {
  const hourly = monthlyWage / 30 / rule.dailyHours;
  const total = hours.day + hours.night + hours.restDay;
  return {
    pay: r2(hourly * (hours.day * rule.dayMultiplier + hours.night * rule.nightMultiplier + hours.restDay * rule.restDayMultiplier)),
    totalHours: total,
  };
}

/**
 * Pure statutory calculators (no DB). Rule values come from payroll-rules.ts.
 * All results stay UNVERIFIED until the accountant signs off the rule rows.
 */
import type { IncomeTaxRule, MartyrsFundRule, OvertimeRule, SocialInsuranceRule } from "./payroll-rules";
import { weekdayOfYmd, ymdFromDayKey } from "@/lib/time/tenant-time";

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

export interface StatutoryRules {
  insurance: { value: SocialInsuranceRule; verified: boolean };
  tax: { value: IncomeTaxRule; verified: boolean };
  martyrs: { value: MartyrsFundRule; verified: boolean };
}

export interface StatutoryResult {
  insuranceEmployee: number;
  insuranceEmployer: number;
  incomeTax: number;
  martyrsFund: number;
  needsAccountant: boolean;
  reasons: string[];
}

/**
 * Statutory deductions on one month. `grossEarnings` = base + overtime + additions - absence - late.
 * Order (UNVERIFIED): insurance first, tax on (gross - employee insurance), martyrs fund on gross.
 * Whole EGP (Int money): each figure rounded to the nearest pound.
 */
export function computeStatutory(
  grossEarnings: number,
  insurableWage: number,
  enrolled: boolean,
  rules: StatutoryRules
): StatutoryResult {
  const reasons: string[] = [];
  const ins = calcSocialInsurance(insurableWage, enrolled, rules.insurance.value);
  if (!rules.insurance.verified) reasons.push("insurance rates not accountant-verified");
  if (ins.clamped) reasons.push(`insurable wage clamped to ${ins.clamped}`);
  const tax = calcIncomeTax(Math.max(0, grossEarnings - ins.employee), rules.tax.value);
  if (!rules.tax.verified) reasons.push("tax rules not accountant-verified");
  if (tax.needsAccountant) reasons.push("tax taper above 600k not implemented");
  const mf = calcMartyrsFund(Math.max(0, grossEarnings), rules.martyrs.value);
  if (!rules.martyrs.verified || rules.martyrs.value.base === "UNKNOWN") reasons.push("martyrs fund base/order unverified");
  return {
    insuranceEmployee: Math.round(ins.employee),
    insuranceEmployer: Math.round(ins.employer),
    incomeTax: Math.round(tax.monthlyTax),
    martyrsFund: Math.round(mf),
    needsAccountant: reasons.length > 0,
    reasons,
  };
}

export interface OvertimeDayInput {
  date: Date;
  status: string;
  workedMinutes: number;
  overtimeMinutes: number;
  scheduledEnd?: Date | null;
  actualClockOut?: Date | null;
}

export interface OvertimeClassification extends OvertimeHours {
  excessHours: number; // above the daily cap, unpaid
  assumptions: string[];
}

function localParts(d: Date, timeZone: string): { minuteOfDay: number } {
  const f = new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const parts = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
  return { minuteOfDay: Number(parts.hour) * 60 + Number(parts.minute) };
}

/**
 * Split one day's overtime into day / night / rest-day hours and apply the daily cap.
 * Rest day = the rule's weekly rest weekday (Friday) or an OFF-status day: all hours there are rest-day tier.
 * Night = overtime minutes falling inside [nightStartHour, nightEndHour) in the company's own time zone.
 * Cap: regular + overtime hours may not exceed maxHoursPerDay; the rest is unpaid and reported as excess.
 */
export function classifyOvertimeDay(day: OvertimeDayInput, rule: OvertimeRule, timeZone = "Africa/Cairo"): OvertimeClassification {
  const assumptions: string[] = [];
  const out: OvertimeClassification = { day: 0, night: 0, restDay: 0, excessHours: 0, assumptions };
  if (day.overtimeMinutes <= 0) return out;
  const restWeekday = rule.restWeekday ?? 5;
  // day.date is a day key (UTC midnight of the tenant date); read its weekday by calendar date.
  const isRest = day.status === "OFF" || weekdayOfYmd(ymdFromDayKey(day.date)) === restWeekday;
  const regularMin = Math.max(0, day.workedMinutes - day.overtimeMinutes);
  const capMin = rule.maxHoursPerDay * 60;
  const paidMin = Math.max(0, Math.min(day.overtimeMinutes, capMin - (isRest ? 0 : regularMin)));
  out.excessHours = r2((day.overtimeMinutes - paidMin) / 60);
  if (paidMin <= 0) return out;
  if (isRest) { out.restDay = r2(paidMin / 60); return out; }

  const end = day.scheduledEnd ?? day.actualClockOut ?? null;
  if (!end) { out.day = r2(paidMin / 60); assumptions.push("no shift end time: overtime treated as day tier"); return out; }
  const ns = (rule.nightStartHour ?? 19) * 60;
  const ne = (rule.nightEndHour ?? 4) * 60;
  const m = localParts(end, timeZone).minuteOfDay;
  let night = 0;
  for (let i = 0; i < paidMin; i++) {
    const t = (m + i) % 1440;
    if (ns > ne ? t >= ns || t < ne : t >= ns && t < ne) night++;
  }
  out.night = r2(night / 60);
  out.day = r2((paidMin - night) / 60);
  return out;
}

export function sumOvertime(classes: OvertimeClassification[]): OvertimeClassification {
  const t: OvertimeClassification = { day: 0, night: 0, restDay: 0, excessHours: 0, assumptions: [] };
  for (const c of classes) {
    t.day += c.day; t.night += c.night; t.restDay += c.restDay; t.excessHours += c.excessHours;
    for (const a of c.assumptions) if (!t.assumptions.includes(a)) t.assumptions.push(a);
  }
  t.day = r2(t.day); t.night = r2(t.night); t.restDay = r2(t.restDay); t.excessHours = r2(t.excessHours);
  return t;
}

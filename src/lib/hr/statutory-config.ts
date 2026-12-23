/**
 * Each company's own payroll statutory setup (insurance, income tax, martyrs
 * fund), set by its HR. Companies differ: some deduct tax and insurance from
 * the employee, some pay them on the employee's behalf, some skip them for
 * certain staff. The law's figures below are only a starting point that HR
 * reviews and confirms for their company.
 */

import { z } from "zod";
import { DEFAULT_RULES, type IncomeTaxRule, type SocialInsuranceRule } from "./payroll-rules";

export const BORNE_BY = ["EMPLOYEE", "COMPANY"] as const;
export type BorneBy = (typeof BORNE_BY)[number];

const rate = z.number().min(0).max(1);
const money = z.number().int().min(0).max(10_000_000);

export const StatutoryConfigSchema = z.object({
  insurance: z.object({
    enabled: z.boolean(),
    employeeRate: rate,
    employerRate: rate,
    minWage: money,
    maxWage: money,
    borneBy: z.enum(BORNE_BY),
    /** The rates and wage limits follow the law for the month being paid, until HR types their own. */
    followLaw: z.boolean().optional(),
  }).refine((v) => v.maxWage === 0 || v.maxWage >= v.minWage, { message: "maxWage < minWage" }),
  tax: z.object({
    enabled: z.boolean(),
    annualPersonalExemption: money,
    borneBy: z.enum(BORNE_BY),
  }),
  martyrs: z.object({
    enabled: z.boolean(),
    rate,
    borneBy: z.enum(BORNE_BY),
  }),
  /** Enrol each new payroll profile in insurance. On for companies that started with it on; older ones enrol by hand. */
  enrollNewEmployees: z.boolean().optional(),
  /** HR confirmed these figures for their company (they no longer show as "needs accountant"). */
  confirmedAt: z.string().nullable(),
  confirmedByName: z.string().nullable(),
});

export type StatutoryConfig = z.infer<typeof StatutoryConfigSchema>;

const lawInsurance = DEFAULT_RULES.find((r) => r.key === "social_insurance")!.value as SocialInsuranceRule;
const lawTax = DEFAULT_RULES.find((r) => r.key === "income_tax")!.value as IncomeTaxRule;

/** Starting point: the law's figures as we know them, unconfirmed, everything off. */
export const DEFAULT_STATUTORY_CONFIG: StatutoryConfig = {
  insurance: {
    enabled: false,
    employeeRate: lawInsurance.employeeRate,
    employerRate: lawInsurance.employerRate,
    minWage: lawInsurance.minInsurableWage,
    maxWage: lawInsurance.maxInsurableWage,
    borneBy: "EMPLOYEE",
  },
  tax: { enabled: false, annualPersonalExemption: lawTax.annualPersonalExemption, borneBy: "EMPLOYEE" },
  martyrs: { enabled: false, rate: 0.0005, borneBy: "EMPLOYEE" },
  confirmedAt: null,
  confirmedByName: null,
};

/**
 * What a new company starts with: insurance, tax and the martyrs fund on, at
 * the law's figures, not confirmed. Runs say "needs the accountant" until the
 * company's HR confirms them. Never applied to companies that already exist.
 */
export const NEW_COMPANY_STATUTORY_CONFIG: StatutoryConfig = {
  ...DEFAULT_STATUTORY_CONFIG,
  insurance: { ...DEFAULT_STATUTORY_CONFIG.insurance, enabled: true, followLaw: true },
  tax: { ...DEFAULT_STATUTORY_CONFIG.tax, enabled: true },
  martyrs: { ...DEFAULT_STATUTORY_CONFIG.martyrs, enabled: true },
  enrollNewEmployees: true,
};

/** The company's saved setup, or the default when none (or an unreadable one) is saved. */
export function statutoryConfigFrom(json: string | null | undefined): StatutoryConfig {
  if (!json) return DEFAULT_STATUTORY_CONFIG;
  try {
    const parsed = StatutoryConfigSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : DEFAULT_STATUTORY_CONFIG;
  } catch {
    return DEFAULT_STATUTORY_CONFIG;
  }
}

/** The setup with the law's insurance figures for one month filled in, when the company follows them. */
export function withLawFigures(config: StatutoryConfig, law: SocialInsuranceRule | null | undefined): StatutoryConfig {
  if (!config.insurance.followLaw || !law) return config;
  return { ...config, insurance: { ...config.insurance, employeeRate: law.employeeRate, employerRate: law.employerRate, minWage: law.minInsurableWage, maxWage: law.maxInsurableWage } };
}

export function anyStatutoryEnabled(config: StatutoryConfig) {
  return config.insurance.enabled || config.tax.enabled || config.martyrs.enabled;
}

export interface CompanyStatutoryResult {
  /** Full amounts owed (to the insurance and tax authorities), whoever pays them. */
  insuranceEmployee: number;
  insuranceEmployer: number;
  incomeTax: number;
  martyrsFund: number;
  /** Part of the employee-side amounts the company pays instead of deducting it. */
  companyPaid: number;
  /** What actually comes off the employee's net pay. */
  deductedFromEmployee: number;
  needsReview: boolean;
  notes: string[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function monthlyIncomeTax(monthlyTaxable: number, rule: IncomeTaxRule): { tax: number; taper: boolean } {
  const annual = Math.max(0, monthlyTaxable * 12 - rule.annualPersonalExemption);
  const taxable = Math.floor(annual / rule.roundDownTo) * rule.roundDownTo;
  let remaining = taxable;
  let floor = 0;
  let tax = 0;
  for (const b of rule.brackets) {
    const top = b.upTo ?? Infinity;
    const slice = Math.max(0, Math.min(remaining, top - floor));
    tax += slice * b.rate;
    remaining -= slice;
    floor = top;
    if (remaining <= 0) break;
  }
  return { tax: r2(tax / 12), taper: rule.taperThresholdAnnual !== null && taxable > rule.taperThresholdAnnual };
}

/**
 * One employee's statutory amounts under the company's setup.
 * `borneByOverride` is the employee's own exception (null = company default).
 */
export function computeCompanyStatutory(input: {
  config: StatutoryConfig;
  grossEarnings: number;
  insurableWage: number;
  insuranceEnrolled: boolean;
  borneByOverride: BorneBy | null;
}): CompanyStatutoryResult {
  const { config } = input;
  const notes: string[] = [];
  let needsReview = !config.confirmedAt;
  if (needsReview) notes.push("statutory figures not yet confirmed by the company's HR");

  let insEmp = 0;
  let insEr = 0;
  if (config.insurance.enabled && input.insuranceEnrolled) {
    const base = Math.min(Math.max(input.insurableWage, config.insurance.minWage), config.insurance.maxWage || Infinity);
    insEmp = base * config.insurance.employeeRate;
    insEr = base * config.insurance.employerRate;
    if (base !== input.insurableWage) notes.push(`insurable wage set to ${base} (company limits)`);
  }

  let tax = 0;
  if (config.tax.enabled) {
    const rule = { ...lawTax, annualPersonalExemption: config.tax.annualPersonalExemption };
    const t = monthlyIncomeTax(Math.max(0, input.grossEarnings - insEmp), rule);
    tax = t.tax;
    if (t.taper) { needsReview = true; notes.push("income above the tax taper threshold: check with the accountant"); }
  }

  const mf = config.martyrs.enabled ? Math.max(0, input.grossEarnings) * config.martyrs.rate : 0;

  const who = (b: BorneBy) => input.borneByOverride ?? b;
  const insuranceEmployee = Math.round(insEmp);
  const incomeTax = Math.round(tax);
  const martyrsFund = Math.round(mf);
  let companyPaid = 0;
  if (who(config.insurance.borneBy) === "COMPANY") companyPaid += insuranceEmployee;
  if (who(config.tax.borneBy) === "COMPANY") companyPaid += incomeTax;
  if (who(config.martyrs.borneBy) === "COMPANY") companyPaid += martyrsFund;
  if (companyPaid > 0) notes.push(`company pays ${companyPaid} on the employee's behalf`);

  return {
    insuranceEmployee,
    insuranceEmployer: Math.round(insEr),
    incomeTax,
    martyrsFund,
    companyPaid,
    deductedFromEmployee: insuranceEmployee + incomeTax + martyrsFund - companyPaid,
    needsReview,
    notes,
  };
}

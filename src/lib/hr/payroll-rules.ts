/**
 * Effective-dated Egyptian payroll rules.
 *
 * Figures are DATA, not code: a change such as the January 2027 insurance
 * step-up is a new row with a later effectiveFrom. The defaults below seed the
 * PayrollRuleSet table and act as the fallback when the table has no row.
 *
 * Every default is UNVERIFIED until the accountant signs off (see `source`).
 * Nothing here is wired into net pay yet (that is step 3).
 */

import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export type RuleKey =
  | "social_insurance"
  | "income_tax"
  | "martyrs_fund"
  | "overtime";

export interface SocialInsuranceRule {
  minInsurableWage: number; // EGP / month
  maxInsurableWage: number; // EGP / month
  employeeRate: number; // fraction of insurable wage
  employerRate: number;
}

export interface TaxBracket {
  upTo: number | null; // annual EGP, null = no upper bound
  rate: number;
}

export interface IncomeTaxRule {
  annualPersonalExemption: number;
  brackets: TaxBracket[];
  roundDownTo: number; // taxable income rounded down to this step
  /** Annual income above which lower brackets are phased out (accountant to confirm mechanics). */
  taperThresholdAnnual: number | null;
}

export interface MartyrsFundRule {
  employeeRate: number;
  base: "GROSS" | "BASIC" | "UNKNOWN";
}

export interface OvertimeRule {
  dayMultiplier: number;
  nightMultiplier: number;
  restDayMultiplier: number;
  maxHoursPerDay: number;
  dailyHours: number;
  weeklyHours: number;
  /** Local (Cairo) hour the night window starts/ends. UNVERIFIED defaults 19 -> 4. Optional so older rows still load. */
  nightStartHour?: number;
  nightEndHour?: number;
  /** Weekly rest weekday, 0=Sunday ... 5=Friday. */
  restWeekday?: number;
}

export interface RuleValueMap {
  social_insurance: SocialInsuranceRule;
  income_tax: IncomeTaxRule;
  martyrs_fund: MartyrsFundRule;
  overtime: OvertimeRule;
}

export interface RuleRow<K extends RuleKey = RuleKey> {
  key: K;
  effectiveFrom: Date;
  effectiveTo?: Date | null;
  value: RuleValueMap[K];
  source: string;
  verifiedByAccountant: boolean;
}

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

export const DEFAULT_RULES: RuleRow[] = [
  {
    key: "social_insurance",
    effectiveFrom: d("2026-01-01"),
    value: { minInsurableWage: 2700, maxInsurableWage: 16700, employeeRate: 0.11, employerRate: 0.1875 },
    source:
      "Wage limits: NOSI https://www.nosi.gov.eg/ar/News/Pages/2025-11-30.aspx (Law 148/2019). Rates: secondary source npiegypt.com, NOT verified against the law text.",
    verifiedByAccountant: false,
  },
  {
    key: "social_insurance",
    effectiveFrom: d("2027-01-01"),
    value: { minInsurableWage: 3200, maxInsurableWage: 19300, employeeRate: 0.115, employerRate: 0.1925 },
    source:
      "Wage limits: press reports of the NOSI announcement, e.g. https://www.banker.news/161536 (Nov 2026). Rates: the law's 1% step-up split equally, from secondary sources, NOT verified against NOSI.",
    verifiedByAccountant: false,
  },
  {
    key: "income_tax",
    effectiveFrom: d("2026-01-01"),
    value: {
      annualPersonalExemption: 20000,
      brackets: [
        { upTo: 40000, rate: 0 },
        { upTo: 55000, rate: 0.1 },
        { upTo: 70000, rate: 0.15 },
        { upTo: 200000, rate: 0.2 },
        { upTo: 400000, rate: 0.225 },
        { upTo: 1200000, rate: 0.25 },
        { upTo: null, rate: 0.275 },
      ],
      roundDownTo: 10,
      taperThresholdAnnual: 600000,
    },
    source: "Law 7/2024 amending Law 91/2005 art. 8, https://portal.eta.gov.eg/sites/default/files/2024-03/law_no.7-2024.pdf",
    verifiedByAccountant: false,
  },
  {
    key: "martyrs_fund",
    effectiveFrom: d("2026-01-01"),
    value: { employeeRate: 0.0005, base: "UNKNOWN" },
    source: "Secondary sources (reformgrp.com, ops360erp.com). Base (gross vs basic) and deduction order unverified.",
    verifiedByAccountant: false,
  },
  {
    key: "overtime",
    effectiveFrom: d("2026-01-01"),
    value: { dayMultiplier: 1.35, nightMultiplier: 1.7, restDayMultiplier: 2, maxHoursPerDay: 12, dailyHours: 8, weeklyHours: 48, nightStartHour: 19, nightEndHour: 4, restWeekday: 5 },
    source: "Labor Law 14/2025 art. 117 and 121, https://eta.gov.eg/sites/default/files/2026-03/law.no_.14.of_.2025.pdf",
    verifiedByAccountant: false,
  },
];

/** Pick the row whose window contains `at` (latest effectiveFrom wins). Pure, no DB. */
export function resolveRule<K extends RuleKey>(
  rows: RuleRow[],
  key: K,
  at: Date
): RuleRow<K> | null {
  const matches = rows
    .filter((r) => r.key === key && r.effectiveFrom <= at && (!r.effectiveTo || r.effectiveTo > at))
    .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime());
  return (matches[0] as RuleRow<K> | undefined) ?? null;
}

/** First instant of a payroll month (UTC), used to pick the rule version. */
export function payrollMonthStart(year: number, month: number): Date {
  return new Date(Date.UTC(year, month - 1, 1));
}

/** Load rules for a payroll month: DB rows first, code defaults as fallback. */
export async function loadRuleForMonth<K extends RuleKey>(
  key: K,
  year: number,
  month: number,
  client: Prisma.TransactionClient = db
): Promise<RuleRow<K> | null> {
  const at = payrollMonthStart(year, month);
  let dbRows: Array<{ key: string; effectiveFrom: Date; effectiveTo: Date | null; valueJson: string; source: string; verifiedByAccountant: boolean }> = [];
  try {
    dbRows = await client.payrollRuleSet.findMany({ where: { key } });
  } catch (error) {
    if (client !== db) throw error; // PostgreSQL cannot continue an aborted transaction.
    dbRows = []; // table unavailable (e.g. migration not applied): fall back to code defaults
  }
  const rows: RuleRow[] = dbRows.map((r) => ({
    key: r.key as RuleKey,
    effectiveFrom: r.effectiveFrom,
    effectiveTo: r.effectiveTo,
    value: JSON.parse(r.valueJson),
    source: r.source,
    verifiedByAccountant: r.verifiedByAccountant,
  }));
  return resolveRule(rows, key, at) ?? resolveRule(DEFAULT_RULES, key, at);
}

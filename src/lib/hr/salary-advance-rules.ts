/**
 * Salary advance (سلفة) rules with no database access.
 *
 * Amounts are whole EGP, like the rest of payroll. An approved advance is
 * deducted in the payroll run of its deduct month (by default the month after
 * approval); a run also picks up approved advances from earlier months that
 * no run has deducted yet, so none is forgotten.
 */

import { dayKeyFromYmd, ymdFromDayKey } from "../time/tenant-time";

/** Largest advance accepted in one request, whatever the salary (EGP). */
export const MAX_ADVANCE_AMOUNT = 1_000_000;

/** Day key of the 1st of a calendar month (month 1–12). */
export function monthStartKey(year: number, month: number): Date {
  return new Date(Date.UTC(year, month - 1, 1));
}

/** The default deduct month: the month after the tenant date `decidedYmd`. */
export function defaultDeductMonth(decidedYmd: string): Date {
  const [y, m] = decidedYmd.split("-").map(Number);
  return monthStartKey(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1);
}

/** Parses an <input type="month"> value ("YYYY-MM") to its month key, or null. */
export function parseDeductMonth(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 2020 || year > 2100 || month < 1 || month > 12) return null;
  return monthStartKey(year, month);
}

/** "YYYY-MM" of a month key, for <input type="month">. */
export function deductMonthInputValue(key: Date): string {
  return ymdFromDayKey(key).slice(0, 7);
}

/** True when an approved advance with this deduct month belongs in the run for year/month. */
export function isDueInPayrollMonth(deductMonth: Date | null, year: number, month: number): boolean {
  if (!deductMonth) return true;
  return dayKeyFromYmd(ymdFromDayKey(deductMonth)).getTime() <= monthStartKey(year, month).getTime();
}

/**
 * The monthly salary an advance is measured against, from the payroll
 * profile: the base salary for monthly pay, or the daily or hourly rate
 * scaled to a month (30 days, 8 hours a day). Null when the profile gives no
 * positive salary, in which case no limit applies.
 */
export function monthlySalaryBasis(profile: {
  active?: boolean;
  salaryType: string;
  baseSalary: number;
  dailyRate?: number | null;
  hourlyRate?: number | null;
} | null | undefined): number | null {
  if (!profile || profile.active === false) return null;
  let basis: number;
  switch (profile.salaryType) {
    case "DAILY":
      basis = profile.dailyRate ? profile.dailyRate * 30 : profile.baseSalary;
      break;
    case "HOURLY":
      basis = profile.hourlyRate ? profile.hourlyRate * 30 * 8 : profile.baseSalary;
      break;
    default:
      basis = profile.baseSalary;
  }
  return basis > 0 ? Math.floor(basis) : null;
}

export type AdvanceLimitCheck =
  | { ok: true; maxAmount: number | null }
  | { ok: false; code: "INVALID_AMOUNT" | "ADVANCE_ABOVE_LIMIT"; maxAmount: number | null };

/**
 * Whether a new advance fits: a whole amount above zero, and, when the
 * employee has a monthly salary, no more than that salary minus the advances
 * already outstanding (pending or approved but not yet deducted).
 */
export function checkAdvanceAmount(amount: number, monthlySalary: number | null, outstanding = 0): AdvanceLimitCheck {
  const maxAmount = monthlySalary === null ? null : Math.max(0, monthlySalary - outstanding);
  if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_ADVANCE_AMOUNT) return { ok: false, code: "INVALID_AMOUNT", maxAmount };
  if (maxAmount !== null && amount > maxAmount) return { ok: false, code: "ADVANCE_ABOVE_LIMIT", maxAmount };
  return { ok: true, maxAmount };
}

/** Total advance deduction for one payroll line. */
export function sumAdvanceDeductions(advances: Array<{ amount: number }>): number {
  return advances.reduce((sum, advance) => sum + advance.amount, 0);
}

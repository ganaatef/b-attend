/**
 * Leave rules with no database access: the default Egyptian leave types,
 * their display names, and leave balance arithmetic.
 *
 * Balances are counted in whole days per calendar year:
 * - openingBalance + accrued is the year's entitlement,
 * - remaining = entitlement − used (approved days),
 * - pending holds days requested but not decided yet,
 * - days an employee can still ask for = remaining − pending.
 * A leave type with annualAllowanceDays 0 (sick, unpaid) has no fixed cap
 * and therefore no balance row.
 */

import { addDaysYmd, dayKeyFromYmd, ymdFromDayKey } from "../time/tenant-time";

type Bilingual = { en: string; ar: string };

export interface DefaultLeaveType {
  code: string;
  name: string;
  paid: boolean;
  requiresApproval: boolean;
  annualAllowanceDays: number;
  carryForwardAllowed: boolean;
  /** Employees must attach a document (sick leave: a medical certificate). */
  requiresDocument?: boolean;
}

/**
 * Leave types every new company starts with (Egyptian labour law defaults).
 * Codes are stable identifiers; names are stored in English and shown in the
 * reader's language through DEFAULT_LEAVE_TYPE_LABELS.
 */
export const DEFAULT_LEAVE_TYPES: readonly DefaultLeaveType[] = [
  { code: "ANNUAL", name: "Annual Leave", paid: true, requiresApproval: true, annualAllowanceDays: 21, carryForwardAllowed: false },
  { code: "CASUAL", name: "Casual Leave", paid: true, requiresApproval: true, annualAllowanceDays: 6, carryForwardAllowed: false },
  // Allowance 0: no fixed yearly cap; each request is approved on its merits.
  { code: "SICK", name: "Sick Leave", paid: true, requiresApproval: true, annualAllowanceDays: 0, carryForwardAllowed: false, requiresDocument: true },
  { code: "UNPAID", name: "Unpaid Leave", paid: false, requiresApproval: true, annualAllowanceDays: 0, carryForwardAllowed: false },
];

export const DEFAULT_LEAVE_TYPE_LABELS: Readonly<Record<string, Bilingual>> = {
  ANNUAL: { en: "Annual Leave", ar: "إجازة سنوية" },
  CASUAL: { en: "Casual Leave", ar: "إجازة عارضة" },
  SICK: { en: "Sick Leave", ar: "إجازة مرضية" },
  UNPAID: { en: "Unpaid Leave", ar: "إجازة بدون أجر" },
};

/** Rows for leaveType.createMany for a company. */
export function defaultLeaveTypeRows(companyId: string) {
  return DEFAULT_LEAVE_TYPES.map((type) => ({ companyId, ...type, active: true }));
}

/**
 * A leave type's name in the reader's language. Built-in types keep their
 * translation while the company has not renamed them; renamed or custom
 * types show the name the company gave them.
 */
export function leaveTypeDisplayName(type: { code: string; name: string }, isArabic: boolean): string {
  const label = DEFAULT_LEAVE_TYPE_LABELS[type.code];
  if (!label || type.name !== label.en) return type.name;
  return isArabic ? label.ar : label.en;
}

/** Arabic name of a built-in leave type that keeps its default name, else null. */
export function leaveTypeArabicName(type: { code: string; name: string }): string | null {
  const label = DEFAULT_LEAVE_TYPE_LABELS[type.code];
  return label && type.name === label.en ? label.ar : null;
}

/** True when the type has a yearly allowance that requests are counted against. */
export function hasLeaveCap(type: { annualAllowanceDays: number }): boolean {
  return type.annualAllowanceDays > 0;
}

// ─────────────────────────────────────────────
// Dates
// ─────────────────────────────────────────────

/** Calendar days from start to end inclusive ("YYYY-MM-DD"); 0 or less when end is before start. */
export function leaveDaysCount(startYmd: string, endYmd: string): number {
  return Math.round((dayKeyFromYmd(endYmd).getTime() - dayKeyFromYmd(startYmd).getTime()) / 86_400_000) + 1;
}

/** The balance year of a leave: the tenant calendar year of its start day key. */
export function leaveYear(startDayKey: Date): number {
  return Number(ymdFromDayKey(startDayKey).slice(0, 4));
}

/**
 * Day-key range of a calendar year, widened by half a day on each side so
 * legacy keys written as Cairo local midnight (22:00Z/21:00Z the day before)
 * still count in the right year.
 */
export function yearDayKeyRange(year: number): { gte: Date; lt: Date } {
  const HALF_DAY = 12 * 60 * 60 * 1000;
  return {
    gte: new Date(Date.UTC(year, 0, 1) - HALF_DAY),
    lt: new Date(Date.UTC(year + 1, 0, 1) - HALF_DAY),
  };
}

/** Every day key from start to end inclusive (capped at 366 days). */
export function leaveDayKeys(startDayKey: Date, endDayKey: Date): Date[] {
  const days: Date[] = [];
  const lastYmd = ymdFromDayKey(endDayKey);
  for (let ymd = ymdFromDayKey(startDayKey); ymd <= lastYmd && days.length < 366; ymd = addDaysYmd(ymd, 1)) {
    days.push(dayKeyFromYmd(ymd));
  }
  return days;
}

// ─────────────────────────────────────────────
// Balance arithmetic
// ─────────────────────────────────────────────

export interface LeaveBalanceCounts {
  openingBalance: number;
  accrued: number;
  used: number;
  pending: number;
  remaining: number;
}

/**
 * The balance a year starts with for a capped leave type, counting requests
 * that already exist for that year (approved days are used, undecided days
 * are pending).
 */
export function initialLeaveBalance(allowanceDays: number, approvedDays = 0, pendingDays = 0): LeaveBalanceCounts {
  return {
    openingBalance: allowanceDays,
    accrued: 0,
    used: approvedDays,
    pending: pendingDays,
    remaining: allowanceDays - approvedDays,
  };
}

/** Days the employee can still request: remaining minus what is already pending. */
export function availableLeaveDays(balance: Pick<LeaveBalanceCounts, "remaining" | "pending">): number {
  return balance.remaining - balance.pending;
}

export type LeaveTransition =
  /** A new request that waits for approval. */
  | "request"
  /** A new request for a type that needs no approval (approved at once). */
  | "requestApproved"
  /** A pending request is approved. */
  | "approve"
  /** A pending request is rejected. */
  | "reject"
  /** A pending request is cancelled. */
  | "cancel";

/** How a transition moves pending/used/remaining, as increments. */
export function leaveBalanceDelta(transition: LeaveTransition, days: number): { pending: number; used: number; remaining: number } {
  switch (transition) {
    case "request": return { pending: days, used: 0, remaining: 0 };
    case "requestApproved": return { pending: 0, used: days, remaining: -days };
    case "approve": return { pending: -days, used: days, remaining: -days };
    case "reject":
    case "cancel": return { pending: -days, used: 0, remaining: 0 };
  }
}

/** A balance after a transition (pure; mirrors the database increments). */
export function applyLeaveTransition<T extends LeaveBalanceCounts>(balance: T, transition: LeaveTransition, days: number): T {
  const delta = leaveBalanceDelta(transition, days);
  return {
    ...balance,
    pending: balance.pending + delta.pending,
    used: balance.used + delta.used,
    remaining: balance.remaining + delta.remaining,
  };
}

/**
 * Whether a transition fits the balance. Requests must fit what is still
 * available; an approval must fit what remains (its own days are already
 * pending). Uncapped types (no balance) always fit, as does any request when
 * the company allows negative balances.
 */
export function leaveFitsBalance(
  balance: Pick<LeaveBalanceCounts, "remaining" | "pending"> | null,
  transition: LeaveTransition,
  days: number,
  allowNegativeBalance = false,
): boolean {
  if (!balance || allowNegativeBalance) return true;
  switch (transition) {
    case "request":
    case "requestApproved":
      return availableLeaveDays(balance) >= days;
    case "approve":
      return balance.remaining >= days;
    default:
      return true;
  }
}

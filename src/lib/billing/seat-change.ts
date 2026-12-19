/**
 * Pure rules for a company owner's request to change the number of paid
 * employees (seats). Shared by the billing page preview and the server action,
 * so both always agree. The server action re-reads everything from the
 * database before deciding; nothing here trusts client input.
 */
import {
  MAX_SEATS,
  MIN_SEATS,
  monthlySeatPrice,
  prorateSeatIncrease,
  type SeatProration,
} from "./seat-pricing";

/** Invoice.seatAction values. */
export const SEAT_INVOICE_ACTIONS = ["START", "INCREASE"] as const;
export type SeatInvoiceAction = (typeof SEAT_INVOICE_ACTIONS)[number];

/** Invoice statuses that still wait for payment. */
export const OPEN_INVOICE_STATUSES = ["DRAFT", "ISSUED", "PENDING_PAYMENT", "OVERDUE"] as const;

export type SeatChangeContext = {
  tenantStatus: string;
  subscription: {
    status: string;
    seats: number | null;
    pendingSeats: number | null;
    currentPeriodStart: Date | null;
    currentPeriodEnd: Date | null;
    isSeatPlan: boolean;
    isTrialPlan: boolean;
  } | null;
  activeEmployees: number;
  hasOpenSeatInvoice: boolean;
  now: Date;
};

/**
 * change: paid per-employee period running; increases are prorated, decreases wait for the next period.
 * start:  trial, expired, or not yet paid; a full first month for the requested seats.
 * legacy: paid on an older fixed-price plan; switching goes through the billing team.
 * closed: cancelled, rejected, suspended or no subscription.
 */
export type SeatChangeMode = "change" | "start" | "legacy" | "closed";

export type SeatChangeErrorCode =
  | "INVALID_SEATS"
  | "CLOSED"
  | "LEGACY_PLAN"
  | "OPEN_INVOICE"
  | "BELOW_EMPLOYEES"
  | "NO_CHANGE";

export type SeatChangeDecision =
  | { kind: "error"; code: SeatChangeErrorCode }
  | { kind: "start"; seats: number; amountDue: number; newMonthly: number }
  | { kind: "increase"; seats: number; amountDue: number; newMonthly: number; proration: SeatProration; periodEnd: Date }
  | { kind: "increase_now"; seats: number; newMonthly: number }
  | { kind: "decrease"; seats: number; newMonthly: number; effectiveAt: Date }
  | { kind: "cancel_decrease"; seats: number };

const CLOSED_TENANT_STATUSES = new Set(["CANCELLED", "REJECTED", "SUSPENDED"]);
const CLOSED_SUBSCRIPTION_STATUSES = new Set(["CANCELLED", "SUSPENDED"]);

export function getSeatChangeMode(ctx: Pick<SeatChangeContext, "tenantStatus" | "subscription" | "now">): SeatChangeMode {
  const sub = ctx.subscription;
  if (!sub || CLOSED_TENANT_STATUSES.has(ctx.tenantStatus) || CLOSED_SUBSCRIPTION_STATUSES.has(sub.status)) return "closed";

  const periodRunning =
    !!sub.currentPeriodStart && !!sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() > ctx.now.getTime();

  if (sub.isSeatPlan && sub.seats !== null && sub.status === "ACTIVE" && periodRunning) return "change";
  if (!sub.isSeatPlan && !sub.isTrialPlan && (sub.status === "ACTIVE" || sub.status === "GRACE_PERIOD")) {
    const unexpired = !sub.currentPeriodEnd || sub.currentPeriodEnd.getTime() > ctx.now.getTime() || sub.status === "GRACE_PERIOD";
    if (unexpired) return "legacy";
  }
  return "start";
}

export function planSeatChange(ctx: SeatChangeContext, requestedSeats: number): SeatChangeDecision {
  if (!Number.isInteger(requestedSeats) || requestedSeats < MIN_SEATS || requestedSeats > MAX_SEATS) {
    return { kind: "error", code: "INVALID_SEATS" };
  }

  const mode = getSeatChangeMode(ctx);
  if (mode === "closed") return { kind: "error", code: "CLOSED" };
  if (mode === "legacy") return { kind: "error", code: "LEGACY_PLAN" };
  if (ctx.hasOpenSeatInvoice) return { kind: "error", code: "OPEN_INVOICE" };
  if (requestedSeats < ctx.activeEmployees) return { kind: "error", code: "BELOW_EMPLOYEES" };

  const newMonthly = monthlySeatPrice(requestedSeats);
  if (mode === "start") return { kind: "start", seats: requestedSeats, amountDue: newMonthly, newMonthly };

  // mode === "change": all of these are non-null by getSeatChangeMode.
  const sub = ctx.subscription!;
  const currentSeats = sub.seats!;
  const periodStart = sub.currentPeriodStart!;
  const periodEnd = sub.currentPeriodEnd!;

  if (requestedSeats > currentSeats) {
    const proration = prorateSeatIncrease({ currentSeats, newSeats: requestedSeats, periodStart, periodEnd, now: ctx.now });
    if (proration.amountDue === 0) return { kind: "increase_now", seats: requestedSeats, newMonthly };
    return { kind: "increase", seats: requestedSeats, amountDue: proration.amountDue, newMonthly, proration, periodEnd };
  }

  if (requestedSeats === currentSeats) {
    if (sub.pendingSeats !== null) return { kind: "cancel_decrease", seats: currentSeats };
    return { kind: "error", code: "NO_CHANGE" };
  }

  if (sub.pendingSeats === requestedSeats) return { kind: "error", code: "NO_CHANGE" };
  return { kind: "decrease", seats: requestedSeats, newMonthly, effectiveAt: periodEnd };
}

/** Seats that take effect when a new period starts after a scheduled decrease. */
export function seatsForNewPeriod(input: { seats: number | null; pendingSeats: number | null; activeEmployees: number }): number | null {
  if (input.pendingSeats === null) return input.seats;
  return Math.max(input.pendingSeats, input.activeEmployees, MIN_SEATS);
}

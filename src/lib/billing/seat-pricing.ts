/**
 * Per-employee ("seat") pricing for B-Attend.
 *
 * This file is pure (no database, no Next.js imports) so it can be used by
 * server actions, client components and unit tests alike. All prices live in
 * SEAT_PRICING: change them here and every page, invoice and test follows.
 *
 * Pricing is graduated, like tax brackets: each employee is charged at the
 * rate of the bracket it falls in. 100 employees = 50 × 40 + 50 × 30.
 * A monthly minimum applies on top of the brackets.
 */

export type SeatTier = {
  /** Last employee number (inclusive) in this bracket; null = no upper bound. */
  upTo: number | null;
  /** Monthly price per employee in this bracket, in whole currency units. */
  unitPrice: number;
};

export type SeatPricingConfig = {
  currency: string;
  minimumMonthly: number;
  tiers: readonly SeatTier[];
};

/** Owner-approved prices (EGP, per employee, per month). */
export const SEAT_PRICING: SeatPricingConfig = {
  currency: "EGP",
  minimumMonthly: 500,
  tiers: [
    { upTo: 50, unitPrice: 40 },
    { upTo: 200, unitPrice: 30 },
    { upTo: null, unitPrice: 20 },
  ],
};

/** Slug of the Plan row that carries per-employee subscriptions. */
export const SEAT_PLAN_SLUG = "per-employee";

export const MIN_SEATS = 1;
export const MAX_SEATS = 10_000;

const DAY_MS = 24 * 60 * 60 * 1000;

export type SeatTierLine = {
  /** First employee number in this bracket (1-based). */
  from: number;
  /** Last employee number of the bracket, or null when unbounded. */
  to: number | null;
  /** Employees billed in this bracket. */
  seats: number;
  unitPrice: number;
  amount: number;
};

export type SeatQuote = {
  seats: number;
  currency: string;
  /** Only brackets that hold at least one employee. */
  lines: SeatTierLine[];
  /** Sum of the brackets before the minimum. */
  tieredTotal: number;
  minimumMonthly: number;
  minimumApplied: boolean;
  /** What the customer pays per month. */
  monthlyTotal: number;
};

export function isValidSeatCount(seats: unknown): seats is number {
  return typeof seats === "number" && Number.isInteger(seats) && seats >= MIN_SEATS && seats <= MAX_SEATS;
}

/** Monthly price for `seats` employees, with a per-bracket breakdown. */
export function quoteSeats(seats: number, config: SeatPricingConfig = SEAT_PRICING): SeatQuote {
  if (!Number.isInteger(seats) || seats < MIN_SEATS) {
    throw new RangeError(`Seat count must be a whole number of at least ${MIN_SEATS}.`);
  }

  const lines: SeatTierLine[] = [];
  let previousUpper = 0;
  let remaining = seats;
  for (const tier of config.tiers) {
    if (remaining <= 0) break;
    const capacity = tier.upTo === null ? Infinity : tier.upTo - previousUpper;
    const inTier = Math.min(remaining, capacity);
    if (inTier > 0) {
      lines.push({
        from: previousUpper + 1,
        to: tier.upTo,
        seats: inTier,
        unitPrice: tier.unitPrice,
        amount: inTier * tier.unitPrice,
      });
      remaining -= inTier;
    }
    if (tier.upTo === null) break;
    previousUpper = tier.upTo;
  }

  const tieredTotal = lines.reduce((sum, line) => sum + line.amount, 0);
  const minimumApplied = tieredTotal < config.minimumMonthly;
  return {
    seats,
    currency: config.currency,
    lines,
    tieredTotal,
    minimumMonthly: config.minimumMonthly,
    minimumApplied,
    monthlyTotal: minimumApplied ? config.minimumMonthly : tieredTotal,
  };
}

export function monthlySeatPrice(seats: number, config: SeatPricingConfig = SEAT_PRICING): number {
  return quoteSeats(seats, config).monthlyTotal;
}

/** Largest employee count whose bracket total is still covered by the monthly minimum. */
export function seatsCoveredByMinimum(config: SeatPricingConfig = SEAT_PRICING): number {
  let seats = MIN_SEATS;
  while (seats < MAX_SEATS && quoteSeats(seats + 1, config).tieredTotal <= config.minimumMonthly) seats += 1;
  return seats;
}

export type SeatProration = {
  currentMonthly: number;
  newMonthly: number;
  monthlyDifference: number;
  daysInPeriod: number;
  daysRemaining: number;
  /** Amount due now, rounded up to the next whole currency unit. */
  amountDue: number;
};

/**
 * Charge for adding seats in the middle of a paid period.
 *
 * amountDue = ceil(monthlyDifference × daysRemaining ÷ daysInPeriod), where
 * a started day counts as a whole remaining day. Integer arithmetic only, so
 * there is no floating-point rounding.
 */
export function prorateSeatIncrease(input: {
  currentSeats: number;
  newSeats: number;
  periodStart: Date;
  periodEnd: Date;
  now: Date;
  config?: SeatPricingConfig;
}): SeatProration {
  const config = input.config ?? SEAT_PRICING;
  if (input.newSeats <= input.currentSeats) throw new RangeError("Proration only applies to a seat increase.");

  const currentMonthly = monthlySeatPrice(input.currentSeats, config);
  const newMonthly = monthlySeatPrice(input.newSeats, config);
  const monthlyDifference = Math.max(0, newMonthly - currentMonthly);

  const daysInPeriod = Math.max(1, Math.round((input.periodEnd.getTime() - input.periodStart.getTime()) / DAY_MS));
  const rawRemaining = Math.ceil((input.periodEnd.getTime() - input.now.getTime()) / DAY_MS);
  const daysRemaining = Math.min(daysInPeriod, Math.max(0, rawRemaining));
  const amountDue = Math.floor((monthlyDifference * daysRemaining + daysInPeriod - 1) / daysInPeriod);

  return { currentMonthly, newMonthly, monthlyDifference, daysInPeriod, daysRemaining, amountDue };
}

/** Employee cap: the paid seat count when set, otherwise the plan limit. */
export function employeeCap(
  subscription: { seats?: number | null } | null | undefined,
  plan: { maxEmployees: number },
): number {
  const seats = subscription?.seats;
  return typeof seats === "number" ? seats : plan.maxEmployees;
}

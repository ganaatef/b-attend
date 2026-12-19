import { describe, expect, it } from "vitest";

import {
  MAX_SEATS,
  SEAT_PRICING,
  employeeCap,
  monthlySeatPrice,
  prorateSeatIncrease,
  quoteSeats,
  seatsCoveredByMinimum,
} from "@/lib/billing/seat-pricing";
import { getSeatChangeMode, planSeatChange, seatsForNewPeriod, type SeatChangeContext } from "@/lib/billing/seat-change";
import { isDemoMode } from "@/lib/demo-mode";

describe("per-employee pricing (owner-approved prices)", () => {
  it("keeps the approved prices in one config", () => {
    expect(SEAT_PRICING).toEqual({
      currency: "EGP",
      minimumMonthly: 500,
      tiers: [
        { upTo: 50, unitPrice: 40 },
        { upTo: 200, unitPrice: 30 },
        { upTo: null, unitPrice: 20 },
      ],
    });
  });

  it.each([
    [1, 40, 500, true],
    [12, 480, 500, true],
    [13, 520, 520, false],
    [30, 1_200, 1_200, false],
    [50, 2_000, 2_000, false],
    [51, 2_030, 2_030, false],
    [100, 3_500, 3_500, false],
    [200, 6_500, 6_500, false],
    [201, 6_520, 6_520, false],
    [500, 12_500, 12_500, false],
  ])("%i employees: brackets %i, pays %i EGP/month", (seats, tiered, total, minimumApplied) => {
    const quote = quoteSeats(seats);
    expect(quote.tieredTotal).toBe(tiered);
    expect(quote.monthlyTotal).toBe(total);
    expect(quote.minimumApplied).toBe(minimumApplied);
    expect(quote.lines.reduce((sum, line) => sum + line.seats, 0)).toBe(seats);
    expect(monthlySeatPrice(seats)).toBe(total);
  });

  it("breaks 100 employees into 50 × 40 + 50 × 30", () => {
    expect(quoteSeats(100).lines).toEqual([
      { from: 1, to: 50, seats: 50, unitPrice: 40, amount: 2_000 },
      { from: 51, to: 200, seats: 50, unitPrice: 30, amount: 1_500 },
    ]);
  });

  it("breaks 500 employees into all three brackets", () => {
    expect(quoteSeats(500).lines).toEqual([
      { from: 1, to: 50, seats: 50, unitPrice: 40, amount: 2_000 },
      { from: 51, to: 200, seats: 150, unitPrice: 30, amount: 4_500 },
      { from: 201, to: null, seats: 300, unitPrice: 20, amount: 6_000 },
    ]);
  });

  it("the minimum covers up to 12 employees", () => {
    expect(seatsCoveredByMinimum()).toBe(12);
  });

  it("rejects zero, negative and fractional seat counts", () => {
    expect(() => quoteSeats(0)).toThrow(RangeError);
    expect(() => quoteSeats(-5)).toThrow(RangeError);
    expect(() => quoteSeats(2.5)).toThrow(RangeError);
  });
});

describe("prorated seat increase", () => {
  const periodStart = new Date("2026-12-01T00:00:00.000Z");
  const periodEnd = new Date("2026-12-31T00:00:00.000Z"); // 30 days

  it("charges the monthly difference for the days left, rounded up to whole EGP", () => {
    // 30 → 40 employees: 1,200 → 1,600 = 400/month; 10 of 30 days left = 133.33 → 134.
    const result = prorateSeatIncrease({ currentSeats: 30, newSeats: 40, periodStart, periodEnd, now: new Date("2026-12-21T00:00:00.000Z") });
    expect(result).toMatchObject({ currentMonthly: 1_200, newMonthly: 1_600, monthlyDifference: 400, daysInPeriod: 30, daysRemaining: 10, amountDue: 134 });
  });

  it("counts a started day as a whole day", () => {
    const result = prorateSeatIncrease({ currentSeats: 30, newSeats: 40, periodStart, periodEnd, now: new Date("2026-12-20T12:00:00.000Z") });
    expect(result.daysRemaining).toBe(11);
    expect(result.amountDue).toBe(147); // ceil(400 × 11 / 30) = ceil(146.67)
  });

  it("charges the full difference on the first day and nothing after the period ends", () => {
    expect(prorateSeatIncrease({ currentSeats: 50, newSeats: 100, periodStart, periodEnd, now: periodStart }).amountDue).toBe(1_500);
    expect(prorateSeatIncrease({ currentSeats: 50, newSeats: 100, periodStart, periodEnd, now: new Date("2027-01-05T00:00:00.000Z") }).amountDue).toBe(0);
  });

  it("is free while both counts are inside the monthly minimum", () => {
    expect(prorateSeatIncrease({ currentSeats: 5, newSeats: 12, periodStart, periodEnd, now: periodStart }).amountDue).toBe(0);
  });

  it("only applies to increases", () => {
    expect(() => prorateSeatIncrease({ currentSeats: 40, newSeats: 30, periodStart, periodEnd, now: periodStart })).toThrow(RangeError);
  });
});

describe("employee cap", () => {
  it("uses paid seats when set, otherwise the plan limit", () => {
    expect(employeeCap({ seats: 30 }, { maxEmployees: 250 })).toBe(30);
    expect(employeeCap({ seats: null }, { maxEmployees: 25 })).toBe(25);
    expect(employeeCap(null, { maxEmployees: 10 })).toBe(10);
  });
});

describe("seat change rules", () => {
  const now = new Date("2026-12-21T00:00:00.000Z");
  const activeSeatSub = {
    status: "ACTIVE",
    seats: 30 as number | null,
    pendingSeats: null as number | null,
    currentPeriodStart: new Date("2026-12-01T00:00:00.000Z"),
    currentPeriodEnd: new Date("2026-12-31T00:00:00.000Z"),
    isSeatPlan: true,
    isTrialPlan: false,
  };
  const ctx = (overrides: Partial<SeatChangeContext> = {}, sub: Partial<typeof activeSeatSub> = {}): SeatChangeContext => ({
    tenantStatus: "ACTIVE",
    subscription: { ...activeSeatSub, ...sub },
    activeEmployees: 20,
    hasOpenSeatInvoice: false,
    now,
    ...overrides,
  });

  it("classifies subscriptions", () => {
    expect(getSeatChangeMode(ctx())).toBe("change");
    expect(getSeatChangeMode(ctx({}, { isSeatPlan: false, isTrialPlan: true, status: "TRIALING", seats: null }))).toBe("start");
    expect(getSeatChangeMode(ctx({}, { currentPeriodEnd: new Date("2026-12-20T00:00:00.000Z") }))).toBe("start");
    expect(getSeatChangeMode(ctx({}, { isSeatPlan: false, seats: null }))).toBe("legacy");
    expect(getSeatChangeMode(ctx({ tenantStatus: "SUSPENDED" }))).toBe("closed");
    expect(getSeatChangeMode(ctx({ subscription: null }))).toBe("closed");
  });

  it("prorates an increase into an invoice", () => {
    const decision = planSeatChange(ctx(), 40);
    expect(decision).toMatchObject({ kind: "increase", seats: 40, amountDue: 134, newMonthly: 1_600 });
  });

  it("applies an increase that costs nothing right away", () => {
    expect(planSeatChange(ctx({ activeEmployees: 3 }, { seats: 5 }), 10)).toMatchObject({ kind: "increase_now", seats: 10 });
  });

  it("schedules a decrease for the period end", () => {
    expect(planSeatChange(ctx(), 25)).toMatchObject({ kind: "decrease", seats: 25, effectiveAt: activeSeatSub.currentPeriodEnd });
  });

  it("refuses a decrease below the employees already added", () => {
    expect(planSeatChange(ctx(), 15)).toEqual({ kind: "error", code: "BELOW_EMPLOYEES" });
  });

  it("cancels a scheduled decrease when the current count is requested again", () => {
    expect(planSeatChange(ctx({}, { pendingSeats: 25 }), 30)).toMatchObject({ kind: "cancel_decrease" });
    expect(planSeatChange(ctx(), 30)).toEqual({ kind: "error", code: "NO_CHANGE" });
  });

  it("starts per-employee billing from a trial with a full first month", () => {
    const trial = ctx({ activeEmployees: 8 }, { isSeatPlan: false, isTrialPlan: true, status: "TRIALING", seats: null });
    expect(planSeatChange(trial, 30)).toEqual({ kind: "start", seats: 30, amountDue: 1_200, newMonthly: 1_200 });
  });

  it("blocks a second request while a seat invoice waits for payment", () => {
    expect(planSeatChange(ctx({ hasOpenSeatInvoice: true }), 40)).toEqual({ kind: "error", code: "OPEN_INVOICE" });
  });

  it("sends fixed-price customers to billing and rejects invalid counts", () => {
    expect(planSeatChange(ctx({}, { isSeatPlan: false, seats: null }), 40)).toEqual({ kind: "error", code: "LEGACY_PLAN" });
    expect(planSeatChange(ctx(), 0)).toEqual({ kind: "error", code: "INVALID_SEATS" });
    expect(planSeatChange(ctx(), MAX_SEATS + 1)).toEqual({ kind: "error", code: "INVALID_SEATS" });
    expect(planSeatChange(ctx(), 33.5)).toEqual({ kind: "error", code: "INVALID_SEATS" });
  });

  it("applies a scheduled decrease at the next period, never below current employees", () => {
    expect(seatsForNewPeriod({ seats: 30, pendingSeats: 20, activeEmployees: 10 })).toBe(20);
    expect(seatsForNewPeriod({ seats: 30, pendingSeats: 20, activeEmployees: 26 })).toBe(26);
    expect(seatsForNewPeriod({ seats: 30, pendingSeats: null, activeEmployees: 26 })).toBe(30);
  });
});

describe("demo banner flag", () => {
  it("is on only for the exact value \"true\"", () => {
    expect(isDemoMode("true")).toBe(true);
    expect(isDemoMode("false")).toBe(false);
    expect(isDemoMode("TRUE")).toBe(false);
    expect(isDemoMode("")).toBe(false);
  });
});

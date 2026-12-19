import { describe, expect, it } from "vitest";

import {
  effectiveInvoiceStatus,
  invoiceStatusFilterWhere,
  isInvoiceOverdue,
  overdueCutoff,
  overdueInvoiceWhere,
} from "@/lib/billing/invoice-status";
import { countsTowardMrr, monthlyRecurringAmount, subscriptionMrr, totalMrr } from "@/lib/billing/mrr";
import { currencyLabel, formatMoney } from "@/lib/money";

const NOW = new Date("2026-12-19T15:30:00Z");

describe("derived overdue invoice status", () => {
  it("cuts off at the start of the current UTC day", () => {
    expect(overdueCutoff(NOW).toISOString()).toBe("2026-12-19T00:00:00.000Z");
  });

  it.each([
    ["PENDING_PAYMENT", "2026-12-18T23:59:59Z", true],
    ["ISSUED", "2026-12-01T00:00:00Z", true],
    ["PENDING_PAYMENT", "2026-12-19T00:00:00Z", false], // due today: still on time
    ["PENDING_PAYMENT", "2026-12-25T00:00:00Z", false],
    ["PAID", "2026-11-01T00:00:00Z", false],
    ["VOID", "2026-11-01T00:00:00Z", false],
    ["REFUNDED", "2026-11-01T00:00:00Z", false],
    ["DRAFT", "2026-11-01T00:00:00Z", false], // not sent to the customer yet
  ])("%s due %s → overdue %s", (status, due, overdue) => {
    expect(isInvoiceOverdue({ status, dueDate: new Date(due) }, NOW)).toBe(overdue);
    expect(effectiveInvoiceStatus({ status, dueDate: new Date(due) }, NOW)).toBe(overdue ? "OVERDUE" : status);
  });

  it("treats a stored OVERDUE as overdue and a missing due date as not overdue", () => {
    expect(isInvoiceOverdue({ status: "OVERDUE", dueDate: null }, NOW)).toBe(true);
    expect(isInvoiceOverdue({ status: "PENDING_PAYMENT", dueDate: null }, NOW)).toBe(false);
    expect(isInvoiceOverdue({ status: "ISSUED", dueDate: "2026-12-10" }, NOW)).toBe(true);
  });

  it("builds list filters that match the derived status", () => {
    const cutoff = overdueCutoff(NOW);
    expect(overdueInvoiceWhere(NOW)).toEqual({
      OR: [{ status: "OVERDUE" }, { status: { in: ["ISSUED", "PENDING_PAYMENT"] }, dueDate: { lt: cutoff } }],
    });
    expect(invoiceStatusFilterWhere("OVERDUE", NOW)).toEqual(overdueInvoiceWhere(NOW));
    expect(invoiceStatusFilterWhere("PENDING_PAYMENT", NOW)).toEqual({
      status: "PENDING_PAYMENT",
      OR: [{ dueDate: null }, { dueDate: { gte: cutoff } }],
    });
    expect(invoiceStatusFilterWhere("PAID", NOW)).toEqual({ status: "PAID" });
    expect(invoiceStatusFilterWhere(undefined, NOW)).toEqual({});
    expect(invoiceStatusFilterWhere("NOT_A_STATUS", NOW)).toBeNull();
  });
});

describe("MRR", () => {
  const monthly = { status: "ACTIVE", billingCycle: "MONTHLY", monthlyAmount: 1200, annualAmount: 0 };
  const annual = { status: "ACTIVE", billingCycle: "ANNUAL", monthlyAmount: 1000, annualAmount: 10_000 };

  it("counts only active subscriptions, annual plans as a twelfth", () => {
    expect(monthlyRecurringAmount(annual)).toBe(833);
    expect(subscriptionMrr(monthly)).toBe(1200);
    expect(subscriptionMrr({ ...monthly, status: "TRIALING" })).toBe(0);
    expect(subscriptionMrr({ ...monthly, status: "PENDING_PAYMENT" })).toBe(0);
    expect(subscriptionMrr(null)).toBe(0);
    expect(countsTowardMrr({ status: "PAST_DUE" })).toBe(false);
    expect(totalMrr([monthly, annual, { ...monthly, status: "CANCELLED" }, null])).toBe(2033);
  });
});

describe("money display", () => {
  it("shows ج.م for EGP in Arabic and keeps EGP in English", () => {
    expect(formatMoney(1200, "EGP", "en")).toBe("1,200 EGP");
    expect(formatMoney(1200, "EGP", "ar")).toBe("1,200 ج.م");
    expect(formatMoney(5, undefined, "ar")).toBe("5 ج.م");
    expect(currencyLabel("usd", "ar")).toBe("USD");
    expect(currencyLabel(null, null)).toBe("EGP");
  });
});

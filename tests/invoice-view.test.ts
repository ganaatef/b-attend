import { describe, expect, it } from "vitest";

import { formatInvoiceDate, invoiceLineDescription } from "@/lib/billing/invoice-view";

const labels = {
  seats: (count: number) => `seats:${count}`,
  seatIncrease: (count: number) => `increase:${count}`,
  plan: (name: string) => `plan:${name}`,
  fallback: "subscription",
};

describe("printable invoice helpers", () => {
  it("formats dates in Cairo with Latin digits", () => {
    // 23:30 UTC on the 31st is already the 1st in Cairo.
    expect(formatInvoiceDate(new Date("2026-12-31T23:30:00Z"), "en")).toBe("1 January 2027");
    expect(formatInvoiceDate(new Date("2026-12-19T10:00:00Z"), "ar")).toMatch(/19/);
    expect(formatInvoiceDate(null, "en")).toBe("—");
  });

  it("describes what the invoice charges for", () => {
    expect(invoiceLineDescription({ seats: 12, seatAction: "START", planName: null }, labels)).toBe("seats:12");
    expect(invoiceLineDescription({ seats: 15, seatAction: "INCREASE", planName: null }, labels)).toBe("increase:15");
    expect(invoiceLineDescription({ seats: null, seatAction: null, planName: "Pro" }, labels)).toBe("plan:Pro");
    expect(invoiceLineDescription({ seats: null, seatAction: null, planName: null }, labels)).toBe("subscription");
  });
});

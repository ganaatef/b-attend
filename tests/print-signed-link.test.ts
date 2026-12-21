import { describe, expect, it, vi } from "vitest";

vi.stubEnv("SESSION_SECRET", "test-secret-for-print-links-0123456789");
const { signedPrintToken, verifyPrintToken } = await import("@/lib/print/signed-link");

describe("signed print links", () => {
  it("accepts a fresh token for the same document", () => {
    const t = signedPrintToken("payslip", "line1");
    expect(verifyPrintToken("payslip", "line1", t)).toBe(true);
  });
  it("rejects another document, another kind, tampering and missing tokens", () => {
    const t = signedPrintToken("payslip", "line1");
    expect(verifyPrintToken("payslip", "line2", t)).toBe(false);
    expect(verifyPrintToken("attendance", "line1", t)).toBe(false);
    expect(verifyPrintToken("payslip", "line1", t.slice(0, -2) + "00")).toBe(false);
    expect(verifyPrintToken("payslip", "line1", undefined)).toBe(false);
    expect(verifyPrintToken("payslip", "line1", "garbage")).toBe(false);
  });
  it("expires after 10 minutes", () => {
    vi.useFakeTimers();
    const t = signedPrintToken("payslip", "line1");
    vi.advanceTimersByTime(11 * 60 * 1000);
    expect(verifyPrintToken("payslip", "line1", t)).toBe(false);
    vi.useRealTimers();
  });
});

import { describe, expect, it } from "vitest";

import { DEFAULT_TIME_ZONE, formatDateTime, safeTimeZone } from "@/lib/utils";

const AT = new Date("2026-12-19T10:05:00Z");

describe("tenant time zone formatting", () => {
  it("shows Cairo time (UTC+2 in winter) when asked", () => {
    expect(formatDateTime(AT, "en-US", "Africa/Cairo")).toContain("12:05");
  });

  it("falls back to Cairo for an empty or invalid zone", () => {
    expect(safeTimeZone(undefined)).toBe(DEFAULT_TIME_ZONE);
    expect(safeTimeZone("Not/AZone")).toBe(DEFAULT_TIME_ZONE);
    expect(formatDateTime(AT, "en-US", null)).toContain("12:05");
  });

  it("keeps a valid configured zone", () => {
    expect(safeTimeZone("Asia/Riyadh")).toBe("Asia/Riyadh");
    expect(formatDateTime(AT, "en-US", "Asia/Riyadh")).toContain("01:05");
  });
});

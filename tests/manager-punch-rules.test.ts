import { describe, expect, it } from "vitest";

import { validateManagerPunchTime } from "@/lib/attendance/manager-punch-rules";

const now = new Date("2026-12-21T10:00:00Z");
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);

describe("manager-recorded punch time", () => {
  it("now needs no reason", () => {
    expect(validateManagerPunchTime({ at: now, now })).toEqual({ ok: true, backdatedMinutes: 0 });
    expect(validateManagerPunchTime({ at: minutesAgo(4), now })).toEqual({ ok: true, backdatedMinutes: 4 });
  });
  it("an earlier time within 12 hours needs a reason", () => {
    expect(validateManagerPunchTime({ at: minutesAgo(90), now })).toEqual({ ok: false, error: "REASON_REQUIRED" });
    expect(validateManagerPunchTime({ at: minutesAgo(90), now, reason: "Covered Zamalek" })).toEqual({ ok: true, backdatedMinutes: 90 });
  });
  it("refuses the future and more than 12 hours back", () => {
    expect(validateManagerPunchTime({ at: minutesAgo(-10), now, reason: "x".repeat(5) })).toEqual({ ok: false, error: "TIME_IN_FUTURE" });
    expect(validateManagerPunchTime({ at: minutesAgo(12 * 60 + 1), now, reason: "late entry" })).toEqual({ ok: false, error: "TIME_TOO_OLD" });
  });
});

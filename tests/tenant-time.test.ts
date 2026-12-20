import { describe, expect, it } from "vitest";

import {
  SHIFT_WINDOW,
  addDaysYmd,
  dayKeyFromYmd,
  formatDayKey,
  formatTenantDate,
  formatTenantTime,
  isYmd,
  monthRangeYmd,
  pickScheduleForInstant,
  resolveTimeZone,
  shiftInstants,
  shiftPunchWindow,
  tenantDayBounds,
  tenantDayKey,
  tenantHm,
  tenantYmd,
  weekdayOfYmd,
  ymdFromDayKey,
  zonedDateTime,
  zoneOffsetMs,
} from "@/lib/time/tenant-time";

const CAIRO = "Africa/Cairo";

describe("zonedDateTime", () => {
  it("uses UTC+2 for a winter Cairo date", () => {
    expect(zonedDateTime("2026-12-21", "09:00", CAIRO).toISOString()).toBe("2026-12-21T07:00:00.000Z");
  });

  it("uses UTC+3 for a summer Cairo date (DST restored in 2023)", () => {
    expect(zonedDateTime("2026-07-15", "09:00", CAIRO).toISOString()).toBe("2026-07-15T06:00:00.000Z");
  });

  it("round-trips through tenantYmd/tenantHm in winter and summer", () => {
    for (const ymd of ["2026-01-03", "2026-04-23", "2026-05-01", "2026-07-15", "2026-10-29", "2026-11-01", "2026-12-21"]) {
      for (const hm of ["00:00", "00:30", "06:00", "09:00", "13:45", "22:00", "23:59"]) {
        const instant = zonedDateTime(ymd, hm, CAIRO);
        // Skip the one hour Cairo skips on its DST start day.
        if (tenantHm(instant, CAIRO) !== hm) continue;
        expect(tenantYmd(instant, CAIRO)).toBe(ymd);
        expect(tenantHm(instant, CAIRO)).toBe(hm);
      }
    }
  });

  it("moves a time in the spring-forward gap past the gap", () => {
    // Cairo DST 2026 starts Friday 24 April at 00:00 → 01:00.
    const instant = zonedDateTime("2026-04-24", "00:30", CAIRO);
    expect(tenantHm(instant, CAIRO)).toBe("01:30");
    expect(tenantYmd(instant, CAIRO)).toBe("2026-04-24");
  });

  it("works for other zones", () => {
    expect(zonedDateTime("2026-12-21", "09:00", "Asia/Riyadh").toISOString()).toBe("2026-12-21T06:00:00.000Z");
    expect(zonedDateTime("2026-12-21", "09:00", "UTC").toISOString()).toBe("2026-12-21T09:00:00.000Z");
  });

  it("rejects malformed input", () => {
    expect(() => zonedDateTime("2026-12-21", "25:00", CAIRO)).toThrow();
    expect(() => zonedDateTime("21/12/2026", "09:00", CAIRO)).toThrow();
  });
});

describe("tenant calendar day", () => {
  it("puts 00:30 Cairo on that Cairo date even though it is the previous UTC date", () => {
    const instant = new Date("2026-12-20T22:30:00Z"); // 00:30 Cairo on 21 Dec
    expect(tenantYmd(instant, CAIRO)).toBe("2026-12-21");
    expect(tenantDayKey(instant, CAIRO).toISOString()).toBe("2026-12-21T00:00:00.000Z");
  });

  it("does the same in summer (UTC+3)", () => {
    const instant = new Date("2026-07-14T21:30:00Z"); // 00:30 Cairo on 15 Jul
    expect(tenantYmd(instant, CAIRO)).toBe("2026-07-15");
  });

  it("gives local-midnight bounds", () => {
    const winter = tenantDayBounds("2026-12-21", CAIRO);
    expect(winter.start.toISOString()).toBe("2026-12-20T22:00:00.000Z");
    expect(winter.end.toISOString()).toBe("2026-12-21T22:00:00.000Z");
    const summer = tenantDayBounds("2026-07-15", CAIRO);
    expect(summer.start.toISOString()).toBe("2026-07-14T21:00:00.000Z");
    expect(summer.end.toISOString()).toBe("2026-07-15T21:00:00.000Z");
  });

  it("has a 23-hour DST start day", () => {
    const { start, end } = tenantDayBounds("2026-04-24", CAIRO);
    expect((end.getTime() - start.getTime()) / 3_600_000).toBe(23);
  });

  it("maps day keys both ways and tolerates legacy local-midnight keys", () => {
    expect(dayKeyFromYmd("2026-12-21").toISOString()).toBe("2026-12-21T00:00:00.000Z");
    expect(ymdFromDayKey(new Date("2026-12-21T00:00:00Z"))).toBe("2026-12-21");
    // A key written by a server running in Cairo (local midnight).
    expect(ymdFromDayKey(new Date("2026-12-20T22:00:00Z"))).toBe("2026-12-21");
  });

  it("does calendar arithmetic", () => {
    expect(addDaysYmd("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysYmd("2026-03-01", -1)).toBe("2026-02-28");
    expect(weekdayOfYmd("2026-12-21")).toBe(1); // Monday
    expect(monthRangeYmd("2026-12-19")).toEqual({ start: "2026-12-01", endExclusive: "2027-01-01" });
    expect(isYmd("2026-02-30")).toBe(false);
    expect(isYmd("2026-02-28")).toBe(true);
  });
});

describe("shift instants and windows", () => {
  it("puts an overnight end on the next day", () => {
    const { expectedStart, expectedEnd } = shiftInstants("2026-12-21", "22:00", "06:00", CAIRO);
    expect(expectedStart.toISOString()).toBe("2026-12-21T20:00:00.000Z");
    expect(expectedEnd.toISOString()).toBe("2026-12-22T04:00:00.000Z");
  });

  it("keeps a day shift on the same day", () => {
    const { expectedStart, expectedEnd } = shiftInstants("2026-07-15", "09:00", "17:00", CAIRO);
    expect(expectedStart.toISOString()).toBe("2026-07-15T06:00:00.000Z");
    expect(expectedEnd.toISOString()).toBe("2026-07-15T14:00:00.000Z");
  });

  it("builds the punch window from the named tolerances", () => {
    const { expectedStart, expectedEnd } = shiftInstants("2026-12-21", "09:00", "17:00", CAIRO);
    const { from, to } = shiftPunchWindow(expectedStart, expectedEnd);
    expect(expectedStart.getTime() - from.getTime()).toBe(SHIFT_WINDOW.EARLY_CLOCK_IN_MINUTES * 60_000);
    expect(to.getTime() - expectedEnd.getTime()).toBe(SHIFT_WINDOW.LATE_CLOCK_OUT_MINUTES * 60_000);
  });

  it("picks yesterday's night shift for a 05:50 clock-out", () => {
    const night = { id: "night", ...shiftInstants("2026-12-21", "22:00", "06:00", CAIRO) };
    const day = { id: "day", ...shiftInstants("2026-12-22", "14:00", "22:00", CAIRO) };
    const now = zonedDateTime("2026-12-22", "05:50", CAIRO);
    expect(pickScheduleForInstant([day, night], now)?.id).toBe("night");
    expect(pickScheduleForInstant([day, night], zonedDateTime("2026-12-22", "13:40", CAIRO))?.id).toBe("day");
    expect(pickScheduleForInstant([day], zonedDateTime("2026-12-22", "05:00", CAIRO))).toBeNull();
  });
});

describe("formatting", () => {
  it("formats instants in the tenant zone and day keys by calendar date", () => {
    const instant = new Date("2026-12-21T07:00:00Z");
    expect(formatTenantTime(instant, CAIRO)).toBe("09:00 AM");
    expect(formatTenantDate(new Date("2026-12-20T22:30:00Z"), CAIRO)).toBe("Dec 21, 2026");
    expect(formatDayKey(new Date("2026-12-21T00:00:00Z"))).toBe("Dec 21, 2026");
    expect(formatTenantTime(null, CAIRO)).toBe("");
  });

  it("validates zones", () => {
    expect(resolveTimeZone("Asia/Riyadh")).toBe("Asia/Riyadh");
    expect(resolveTimeZone("Mars/Base")).toBe(CAIRO);
    expect(resolveTimeZone(undefined)).toBe(CAIRO);
    expect(zoneOffsetMs(new Date("2026-12-21T07:00:00Z"), CAIRO)).toBe(2 * 3_600_000);
    expect(zoneOffsetMs(new Date("2026-07-15T07:00:00Z"), CAIRO)).toBe(3 * 3_600_000);
  });
});

import { monthKeyBounds, tenantDateRange, tenantToday } from "@/lib/time/tenant-time";
describe("tenant today, month and report ranges", () => {
  it("gives the Cairo date's keys and local-midnight bounds at 00:30 Cairo", () => {
    const now = zonedDateTime("2026-12-22", "00:30", CAIRO); // 2026-12-21T22:30Z
    const today = tenantToday(CAIRO, now);
    expect(today.ymd).toBe("2026-12-22");
    expect(today.key.toISOString()).toBe("2026-12-22T00:00:00.000Z");
    expect(today.nextKey.toISOString()).toBe("2026-12-23T00:00:00.000Z");
    expect(today.bounds.start.toISOString()).toBe("2026-12-21T22:00:00.000Z");
  });

  it("bounds a month's day keys, including the last day", () => {
    const { start, end } = monthKeyBounds(2026, 2);
    expect(start.toISOString()).toBe("2026-02-01T00:00:00.000Z");
    expect(dayKeyFromYmd("2026-02-28") <= end).toBe(true);
    expect(dayKeyFromYmd("2026-03-01") <= end).toBe(false);
  });

  it("defaults a report range to the tenant month so far, on the tenant date", () => {
    // 1 July 00:30 Cairo (summer) is still 30 June in UTC.
    const now = zonedDateTime("2026-07-01", "00:30", CAIRO);
    const r = tenantDateRange(undefined, null, CAIRO, now);
    expect(r.fromYmd).toBe("2026-07-01");
    expect(r.toYmd).toBe("2026-07-01");
    expect(r.toKeyExclusive.toISOString()).toBe("2026-07-02T00:00:00.000Z");
    expect(tenantDateRange("2026-06-01", "2026-06-30", CAIRO, now).fromKey.toISOString()).toBe("2026-06-01T00:00:00.000Z");
    expect(tenantDateRange("garbage", "2026-13-45", CAIRO, now).fromYmd).toBe("2026-07-01");
  });
});

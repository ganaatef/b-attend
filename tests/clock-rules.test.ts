import { describe, expect, it } from "vitest";

import { canPairClockOut, hasCurrentOpenClockIn, manualPunchInstant, punchTarget } from "@/lib/attendance/clock-rules";
import { dayKeyFromYmd, pickScheduleForInstant, shiftInstants, zonedDateTime } from "@/lib/time/tenant-time";

const CAIRO = "Africa/Cairo";

describe("clock rules", () => {
  const ymd = "2026-12-21";
  const next = "2026-12-22";
  const night = { id: "night", date: dayKeyFromYmd(ymd), ...shiftInstants(ymd, "22:00", "06:00", CAIRO) };
  const nextDay = { id: "day", date: dayKeyFromYmd(next), ...shiftInstants(next, "09:00", "17:00", CAIRO) };
  const clockIn = { type: "CLOCK_IN", timestamp: zonedDateTime(ymd, "21:58", CAIRO) };

  it("lets a night shift clock out after midnight onto the day it started", () => {
    const now = zonedDateTime(next, "06:02", CAIRO);
    expect(canPairClockOut(clockIn, now)).toBe(true);
    const target = punchTarget({
      type: "CLOCK_OUT",
      now,
      timeZone: CAIRO,
      todayKey: dayKeyFromYmd(next),
      todaySchedule: nextDay,
      // At 06:02 the next day's 09:00 shift window has opened too.
      currentSchedule: pickScheduleForInstant([night, nextDay], now),
      lastPunch: clockIn,
      lastPunchSchedule: night,
    });
    expect(target.schedule?.id).toBe("night");
    expect(target.dayKey.toISOString()).toBe("2026-12-21T00:00:00.000Z");
  });

  it("puts a clock-in at 21:58 on that Cairo date's night shift", () => {
    const now = zonedDateTime(ymd, "21:58", CAIRO);
    const target = punchTarget({
      type: "CLOCK_IN",
      now,
      timeZone: CAIRO,
      todayKey: dayKeyFromYmd(ymd),
      todaySchedule: night,
      currentSchedule: pickScheduleForInstant([night, nextDay], now),
      lastPunch: null,
      lastPunchSchedule: null,
    });
    expect(target.schedule?.id).toBe("night");
    expect(target.dayKey.toISOString()).toBe("2026-12-21T00:00:00.000Z");
  });

  it("uses the tenant date (not the UTC date) for an unscheduled 00:30 clock-in", () => {
    const now = zonedDateTime(next, "00:30", CAIRO); // 22:30Z on the 21st
    const target = punchTarget({
      type: "CLOCK_IN",
      now,
      timeZone: CAIRO,
      todayKey: dayKeyFromYmd(next),
      todaySchedule: null,
      currentSchedule: null,
      lastPunch: null,
      lastPunchSchedule: null,
    });
    expect(target.dayKey.toISOString()).toBe("2026-12-22T00:00:00.000Z");
  });

  it("refuses a clock-out with no clock-in in the last 24 hours", () => {
    expect(canPairClockOut(null, new Date())).toBe(false);
    expect(canPairClockOut({ type: "CLOCK_OUT", timestamp: new Date() }, new Date())).toBe(false);
    expect(canPairClockOut(clockIn, zonedDateTime("2026-12-23", "00:00", CAIRO))).toBe(false);
  });

  it("keeps the employee on the clock through the shift window, then frees the next clock-in", () => {
    expect(hasCurrentOpenClockIn({ lastPunch: clockIn, lastPunchSchedule: night, now: zonedDateTime(next, "11:59", CAIRO) })).toBe(true);
    expect(hasCurrentOpenClockIn({ lastPunch: clockIn, lastPunchSchedule: night, now: zonedDateTime(next, "12:01", CAIRO) })).toBe(false);
    // Without a timed shift a clock-in (21:58) stays open 16 hours at most.
    expect(hasCurrentOpenClockIn({ lastPunch: clockIn, lastPunchSchedule: null, now: zonedDateTime(next, "13:57", CAIRO) })).toBe(true);
    expect(hasCurrentOpenClockIn({ lastPunch: clockIn, lastPunchSchedule: null, now: zonedDateTime(next, "13:59", CAIRO) })).toBe(false);
  });

  it("a clock-out the next day can't pair with a forgotten unscheduled clock-in", () => {
    expect(canPairClockOut(clockIn, zonedDateTime(next, "13:57", CAIRO), null)).toBe(true);
    expect(canPairClockOut(clockIn, zonedDateTime(next, "19:00", CAIRO), null)).toBe(false);
    // With a timed shift the shift window still decides.
    expect(canPairClockOut(clockIn, zonedDateTime(next, "19:00", CAIRO), night)).toBe(true);
  });
});

describe("manual punch instants", () => {
  it("stamps a manual clock-in at the Cairo wall time of the request date", () => {
    expect(manualPunchInstant({ type: "CLOCK_IN", ymd: "2026-12-21", hm: "09:00", timeZone: CAIRO }).toISOString())
      .toBe("2026-12-21T07:00:00.000Z");
    expect(manualPunchInstant({ type: "CLOCK_IN", ymd: "2026-07-15", hm: "09:00", timeZone: CAIRO }).toISOString())
      .toBe("2026-07-15T06:00:00.000Z");
  });

  it("puts an overnight manual clock-out on the next morning", () => {
    const { expectedStart } = shiftInstants("2026-12-21", "22:00", "06:00", CAIRO);
    expect(manualPunchInstant({ type: "CLOCK_OUT", ymd: "2026-12-21", hm: "06:00", timeZone: CAIRO, reference: expectedStart }).toISOString())
      .toBe("2026-12-22T04:00:00.000Z");
  });

  it("keeps a same-day manual clock-out on that day", () => {
    const { expectedStart } = shiftInstants("2026-12-21", "09:00", "17:00", CAIRO);
    expect(manualPunchInstant({ type: "CLOCK_OUT", ymd: "2026-12-21", hm: "17:00", timeZone: CAIRO, reference: expectedStart }).toISOString())
      .toBe("2026-12-21T15:00:00.000Z");
  });
});

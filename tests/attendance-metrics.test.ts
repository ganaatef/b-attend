import { describe, expect, it } from "vitest";

import { computeAttendanceMetrics, type MetricsPolicy, type MetricsPunch } from "@/lib/attendance/metrics";
import { shiftInstants, zonedDateTime } from "@/lib/time/tenant-time";

const CAIRO = "Africa/Cairo";

const policy: MetricsPolicy = {
  lateGraceMinutes: 0,
  earlyLeaveGraceMinutes: 0,
  overtimeStartsAfterMinutes: 8 * 60,
  requiresOvertimeApproval: false,
  breakMinutes: 0,
};

function schedule(ymd: string, start: string, end: string) {
  return { status: "SCHEDULED", ...shiftInstants(ymd, start, end, CAIRO), shiftPolicy: policy };
}

function punch(type: "CLOCK_IN" | "CLOCK_OUT", ymd: string, hm: string): MetricsPunch {
  return { type, status: "ACCEPTED", timestamp: zonedDateTime(ymd, hm, CAIRO), insideGeofence: true };
}

function metrics(s: ReturnType<typeof schedule>, punches: MetricsPunch[], nowYmd: string, nowHm: string) {
  return computeAttendanceMetrics({
    schedule: s,
    punches,
    now: zonedDateTime(nowYmd, nowHm, CAIRO),
    absentAfter: s.expectedEnd!,
  });
}

for (const [season, ymd, next] of [
  ["winter (UTC+2)", "2026-12-21", "2026-12-22"],
  ["summer (UTC+3)", "2026-07-15", "2026-07-16"],
] as const) {
  describe(`attendance metrics on a ${season} date`, () => {
    const day = schedule(ymd, "09:00", "17:00");

    it("is not late for a 08:55 Cairo clock-in on a 09:00 shift", () => {
      const m = metrics(day, [punch("CLOCK_IN", ymd, "08:55")], ymd, "10:00");
      expect(m.lateMinutes).toBe(0);
      expect(m.status).toBe("MISSING_CLOCK_OUT");
    });

    it("is 30 minutes late for a 09:30 Cairo clock-in", () => {
      const m = metrics(day, [punch("CLOCK_IN", ymd, "09:30"), punch("CLOCK_OUT", ymd, "17:00")], ymd, "18:00");
      expect(m.lateMinutes).toBe(30);
      expect(m.earlyLeaveMinutes).toBe(0);
      expect(m.status).toBe("LATE");
    });

    it("has no early leave for a 17:00 clock-out and counts worked minutes", () => {
      const m = metrics(day, [punch("CLOCK_IN", ymd, "08:55"), punch("CLOCK_OUT", ymd, "17:00")], ymd, "18:00");
      expect(m.earlyLeaveMinutes).toBe(0);
      expect(m.lateMinutes).toBe(0);
      expect(m.workedMinutes).toBe(8 * 60 + 5);
      expect(m.status).toBe("OVERTIME");
    });

    it("counts 60 minutes of early leave for a 16:00 clock-out", () => {
      const m = metrics(day, [punch("CLOCK_IN", ymd, "09:00"), punch("CLOCK_OUT", ymd, "16:00")], ymd, "18:00");
      expect(m.earlyLeaveMinutes).toBe(60);
      expect(m.status).toBe("EARLY_LEAVE");
    });

    it("completes a 22:00–06:00 night shift punched 21:58 and next-day 06:02", () => {
      const night = schedule(ymd, "22:00", "06:00");
      const m = metrics(night, [punch("CLOCK_IN", ymd, "21:58"), punch("CLOCK_OUT", next, "06:02")], next, "07:00");
      expect(m.lateMinutes).toBe(0);
      expect(m.earlyLeaveMinutes).toBe(0);
      expect(m.workedMinutes).toBe(8 * 60 + 4);
      expect(m.actualClockOut?.toISOString()).toBe(zonedDateTime(next, "06:02", CAIRO).toISOString());
      expect(m.exceptionFlags).not.toContain("MISSING_CLOCK_OUT");
      expect(m.status).toBe("OVERTIME");
    });

    it("is not absent before a night shift ends, and absent after", () => {
      const night = schedule(ymd, "22:00", "06:00");
      expect(metrics(night, [], next, "05:00").status).toBe("ON_TIME");
      expect(metrics(night, [], next, "06:30").status).toBe("ABSENT");
    });
  });
}

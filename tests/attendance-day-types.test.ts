import { describe, expect, it } from "vitest";

import { computeAttendanceMetrics, type MetricsPolicy, type MetricsPunch } from "@/lib/attendance/metrics";
import { shiftInstants, tenantDayBounds, zonedDateTime } from "@/lib/time/tenant-time";

const CAIRO = "Africa/Cairo";
const policy: MetricsPolicy = { lateGraceMinutes: 10, earlyLeaveGraceMinutes: 0, overtimeStartsAfterMinutes: 480, requiresOvertimeApproval: true, breakMinutes: 0 };
const punch = (type: "CLOCK_IN" | "CLOCK_OUT", ymd: string, hm: string, extra: Partial<MetricsPunch> = {}): MetricsPunch => ({
  type, status: "ACCEPTED", timestamp: zonedDateTime(ymd, hm, CAIRO), insideGeofence: true, ...extra,
});
const YMD = "2026-12-25";
const after = zonedDateTime("2026-12-27", "12:00", CAIRO);
const scheduled = { status: "SCHEDULED", ...shiftInstants(YMD, "09:00", "17:00", CAIRO), shiftPolicy: policy };

describe("rest-day and holiday attendance", () => {
  it("work on a day off with no schedule is REST_DAY_WORK, never ABSENT, and not overtime", () => {
    const m = computeAttendanceMetrics({
      schedule: null, punches: [punch("CLOCK_IN", YMD, "10:00"), punch("CLOCK_OUT", YMD, "20:00")],
      now: after, absentAfter: tenantDayBounds(YMD, CAIRO).end, dayType: "DAY_OFF",
    });
    expect(m.status).toBe("REST_DAY_WORK");
    expect(m.workedMinutes).toBe(600);
    expect(m.overtimeMinutes).toBe(0);
    expect(m.requiresApproval).toBe(false);
  });

  it("a day off with nothing recorded is OFF, a holiday HOLIDAY (also with a schedule)", () => {
    expect(computeAttendanceMetrics({ schedule: null, punches: [], now: after, absentAfter: after, dayType: "DAY_OFF" }).status).toBe("OFF");
    expect(computeAttendanceMetrics({ schedule: scheduled, punches: [], now: after, absentAfter: scheduled.expectedEnd, dayType: "HOLIDAY" }).status).toBe("HOLIDAY");
  });

  it("a scheduled shift on the employee's own day off is OFF, not ABSENT, when nobody came", () => {
    expect(computeAttendanceMetrics({ schedule: scheduled, punches: [], now: after, absentAfter: scheduled.expectedEnd, dayType: "DAY_OFF" }).status).toBe("OFF");
    expect(computeAttendanceMetrics({ schedule: scheduled, punches: [], now: after, absentAfter: scheduled.expectedEnd }).status).toBe("ABSENT");
  });

  it("work on a holiday is HOLIDAY_WORK with all minutes worked, no lateness", () => {
    const m = computeAttendanceMetrics({
      schedule: scheduled, punches: [punch("CLOCK_IN", YMD, "11:00"), punch("CLOCK_OUT", YMD, "19:00")],
      now: after, absentAfter: scheduled.expectedEnd, dayType: "HOLIDAY",
    });
    expect(m.status).toBe("HOLIDAY_WORK");
    expect(m.workedMinutes).toBe(480);
    expect(m.lateMinutes).toBe(0);
    expect(m.overtimeMinutes).toBe(0);
  });
});

describe("employee daily target and overtime approval", () => {
  it("overtime starts after the employee's own daily minutes", () => {
    const m = computeAttendanceMetrics({
      schedule: scheduled, punches: [punch("CLOCK_IN", YMD, "09:00"), punch("CLOCK_OUT", YMD, "17:00")],
      now: after, absentAfter: scheduled.expectedEnd, dailyTargetMinutes: 360,
    });
    expect(m.overtimeMinutes).toBe(120);
    expect(m.requiresApproval).toBe(true);
  });

  it("the company switch can turn the overtime review off", () => {
    const m = computeAttendanceMetrics({
      schedule: scheduled, punches: [punch("CLOCK_IN", YMD, "09:00"), punch("CLOCK_OUT", YMD, "18:00")],
      now: after, absentAfter: scheduled.expectedEnd, overtimeApprovalRequired: false,
    });
    expect(m.overtimeMinutes).toBe(60);
    expect(m.requiresApproval).toBe(false);
  });

  it("an outside-geofence punch on an approved mission is not flagged", () => {
    const m = computeAttendanceMetrics({
      schedule: scheduled,
      punches: [punch("CLOCK_IN", YMD, "09:00", { insideGeofence: false, missionId: "m1" }), punch("CLOCK_OUT", YMD, "17:00", { insideGeofence: false, missionId: "m1" })],
      now: after, absentAfter: scheduled.expectedEnd,
    });
    expect(m.status).toBe("ON_TIME");
    expect(m.exceptionFlags).not.toContain("OUTSIDE_GEOFENCE");
  });
});

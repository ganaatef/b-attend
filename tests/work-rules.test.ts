import { describe, expect, it } from "vitest";

import {
  classifyDay,
  dailyTargetMinutes,
  decideUnscheduledPunch,
  effectiveDayType,
  hasOwnDaysOff,
  isWeeklyDayOff,
  overtimeAfterMinimum,
  resolveWeeklyDaysOff,
} from "@/lib/attendance/work-rules";
import { parseWorkPatternForm } from "@/lib/attendance/work-pattern-form";
import { countNonHolidayDays } from "@/lib/attendance/holidays";

// 2026-12-25 is a Friday, 2026-12-26 a Saturday, 2026-12-27 a Sunday.
const FRI = "2026-12-25";
const SAT = "2026-12-26";
const SUN = "2026-12-27";

describe("weekly days off precedence (employee > policy > none)", () => {
  it("uses the employee's own days when set", () => {
    expect(resolveWeeklyDaysOff({ weeklyDaysOff: "SUNDAY" }, { weekendDays: "FRIDAY,SATURDAY" })).toEqual(["SUNDAY"]);
  });
  it("treats an empty string as 'no fixed day off', still overriding the policy", () => {
    expect(resolveWeeklyDaysOff({ weeklyDaysOff: "" }, { weekendDays: "FRIDAY" })).toEqual([]);
    expect(hasOwnDaysOff({ weeklyDaysOff: "" })).toBe(true);
  });
  it("falls back to the shift policy when the employee has none", () => {
    expect(resolveWeeklyDaysOff({ weeklyDaysOff: null }, { weekendDays: "FRIDAY,SATURDAY" })).toEqual(["SATURDAY", "FRIDAY"]);
    expect(hasOwnDaysOff({ weeklyDaysOff: null })).toBe(false);
  });
  it("has no days off without either", () => {
    expect(resolveWeeklyDaysOff(null, null)).toEqual([]);
  });
  it("matches dates by tenant calendar weekday", () => {
    expect(isWeeklyDayOff(FRI, ["FRIDAY"])).toBe(true);
    expect(isWeeklyDayOff(SAT, ["FRIDAY"])).toBe(false);
  });
});

describe("day classification", () => {
  it("a public holiday wins over a weekly day off", () => {
    expect(classifyDay({ ymd: FRI, daysOff: ["FRIDAY"], holidayYmds: [FRI] })).toBe("HOLIDAY");
  });
  it("classifies day off and working day", () => {
    expect(classifyDay({ ymd: SAT, daysOff: ["FRIDAY", "SATURDAY"], holidayYmds: [] })).toBe("DAY_OFF");
    expect(classifyDay({ ymd: SUN, daysOff: ["FRIDAY", "SATURDAY"], holidayYmds: new Set() })).toBe("WORKDAY");
  });
  it("with a schedule, only the employee's own days off count (a policy weekend shift is deliberate)", () => {
    const policy = { weekendDays: "FRIDAY" };
    expect(effectiveDayType({ ymd: FRI, hasSchedule: true, employee: { weeklyDaysOff: null }, policy, holidayYmds: [] })).toBe("WORKDAY");
    expect(effectiveDayType({ ymd: FRI, hasSchedule: false, employee: { weeklyDaysOff: null }, policy, holidayYmds: [] })).toBe("DAY_OFF");
    expect(effectiveDayType({ ymd: SUN, hasSchedule: true, employee: { weeklyDaysOff: "SUNDAY" }, policy, holidayYmds: [] })).toBe("DAY_OFF");
    expect(effectiveDayType({ ymd: SUN, hasSchedule: true, employee: { weeklyDaysOff: null }, policy, holidayYmds: [SUN] })).toBe("HOLIDAY");
  });
});

describe("daily target and overtime minimum", () => {
  it("uses the employee's daily minutes, else the policy's overtime start, else 8 hours", () => {
    expect(dailyTargetMinutes({ dailyWorkMinutes: 360 }, { overtimeStartsAfterMinutes: 480 })).toBe(360);
    expect(dailyTargetMinutes({ dailyWorkMinutes: null }, { overtimeStartsAfterMinutes: 540 })).toBe(540);
    expect(dailyTargetMinutes(null, null)).toBe(480);
  });
  it("extra time shorter than the company minimum is not overtime; at or above it all of it counts", () => {
    expect(overtimeAfterMinimum(20, 30)).toBe(0);
    expect(overtimeAfterMinimum(30, 30)).toBe(30);
    expect(overtimeAfterMinimum(95, 30)).toBe(95);
    expect(overtimeAfterMinimum(10, 0)).toBe(10);
    expect(overtimeAfterMinimum(-5, 0)).toBe(0);
  });
});

describe("clocking on a day without a schedule", () => {
  const base = { hasSchedule: false, allowNoScheduleClockIn: false };
  it("allows rest-day and holiday work when the department allows it", () => {
    expect(decideUnscheduledPunch({ ...base, dayType: "DAY_OFF", allowClockOnDaysOff: true })).toBe("REST_DAY_WORK");
    expect(decideUnscheduledPunch({ ...base, dayType: "HOLIDAY", allowClockOnDaysOff: true })).toBe("HOLIDAY_WORK");
  });
  it("keeps NO_SCHEDULE on a working day and when the setting is off", () => {
    expect(decideUnscheduledPunch({ ...base, dayType: "WORKDAY", allowClockOnDaysOff: true })).toBe("NO_SCHEDULE");
    expect(decideUnscheduledPunch({ ...base, dayType: "DAY_OFF", allowClockOnDaysOff: false })).toBe("NO_SCHEDULE");
  });
  it("still honours the existing no-schedule switches and real schedules", () => {
    expect(decideUnscheduledPunch({ ...base, allowNoScheduleClockIn: true, dayType: "WORKDAY", allowClockOnDaysOff: false })).toBe("UNSCHEDULED_ALLOWED");
    expect(decideUnscheduledPunch({ hasSchedule: true, allowNoScheduleClockIn: false, dayType: "DAY_OFF", allowClockOnDaysOff: false })).toBe("SCHEDULED");
  });
});

describe("work pattern form", () => {
  function form(values: Record<string, string>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) fd.set(k, v);
    return fd;
  }
  it("empty hours and 'follow policy' store nulls", () => {
    expect(parseWorkPatternForm(form({ dailyWorkHours: "", dailyWorkExtraMinutes: "", weeklyDaysOffMode: "POLICY", weeklyDaysOff: "" })))
      .toEqual({ ok: true, dailyWorkMinutes: null, weeklyDaysOff: null });
  });
  it("custom days and hours", () => {
    expect(parseWorkPatternForm(form({ dailyWorkHours: "7", dailyWorkExtraMinutes: "30", weeklyDaysOffMode: "CUSTOM", weeklyDaysOff: "saturday,FRIDAY" })))
      .toEqual({ ok: true, dailyWorkMinutes: 450, weeklyDaysOff: "SATURDAY,FRIDAY" });
    expect(parseWorkPatternForm(form({ weeklyDaysOffMode: "CUSTOM", weeklyDaysOff: "" }))).toEqual({ ok: true, dailyWorkMinutes: null, weeklyDaysOff: "" });
  });
  it("rejects impossible hours", () => {
    expect(parseWorkPatternForm(form({ dailyWorkHours: "17" })).ok).toBe(false);
    expect(parseWorkPatternForm(form({ dailyWorkHours: "0", dailyWorkExtraMinutes: "10" })).ok).toBe(false);
    expect(parseWorkPatternForm(form({ dailyWorkHours: "8", dailyWorkExtraMinutes: "75" })).ok).toBe(false);
  });
});

describe("leave days skip public holidays", () => {
  it("counts only non-holiday calendar days", () => {
    expect(countNonHolidayDays("2027-01-05", "2027-01-08", new Set(["2027-01-07"]))).toBe(3);
    expect(countNonHolidayDays("2027-01-07", "2027-01-07", new Set(["2027-01-07"]))).toBe(0);
  });
});

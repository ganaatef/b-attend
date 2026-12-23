/**
 * Pure attendance-day calculation: lateness, early leave, worked minutes,
 * overtime and status from a schedule and the punches that belong to it.
 * No database or clock access, so it can be tested directly.
 */

import type { DayType } from "./work-rules";
import { SHIFT_WINDOW } from "@/lib/time/tenant-time";

export interface MetricsPolicy {
  lateGraceMinutes: number;
  earlyLeaveGraceMinutes: number;
  overtimeStartsAfterMinutes: number;
  requiresOvertimeApproval: boolean;
  breakMinutes: number;
}

export interface MetricsSchedule {
  status: string;
  expectedStart: Date | null;
  expectedEnd: Date | null;
  shiftPolicy: MetricsPolicy | null;
}

export interface MetricsPunch {
  type: string;
  status: string;
  timestamp: Date;
  insideGeofence: boolean | null;
  /** Set when the punch was made on an approved mission (off-site work). */
  missionId?: string | null;
}

export interface AttendanceMetricsInput {
  schedule: MetricsSchedule | null;
  /** Punches that belong to this attendance day, any order. */
  punches: MetricsPunch[];
  /** The current instant. */
  now: Date;
  /**
   * With no clock-in, the day counts as ABSENT once `now` is past this instant
   * (the end of the shift, or the end of the tenant day without a shift end).
   */
  absentAfter: Date;
  /**
   * What the day is for this employee: a working day (default), one of their
   * weekly days off, or a public holiday. Nobody is ABSENT on a day off or a
   * holiday, and work on those days is recorded as rest-day / holiday work.
   */
  dayType?: DayType;
  /** The employee's own daily target; replaces the policy's overtime start. */
  dailyTargetMinutes?: number | null;
  /** Company switch: overtime needs approval (combined with the shift policy's). Default true. */
  overtimeApprovalRequired?: boolean;
  /**
   * What an ordinary day with no shift and no punches is: LEAVE when one is
   * approved, ABSENT for staff who work without a schedule, else a day with
   * nothing expected.
   */
  emptyDayStatus?: "LEAVE" | "ABSENT" | "OFF";
}

export interface AttendanceMetrics {
  status: string;
  actualClockIn: Date | null;
  actualClockOut: Date | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  breakMinutes: number;
  workedMinutes: number;
  overtimeMinutes: number;
  exceptionFlags: string[];
  requiresApproval: boolean;
}

function minutesBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 60000);
}

/** A punch outside the geofence that needs a look: not rejected and not on an approved mission. */
function isUnexplainedOutsidePunch(p: MetricsPunch): boolean {
  return p.insideGeofence === false && p.status !== "REJECTED" && !p.missionId;
}

/** They came long before the shift or after it ended, or left before it started. */
export function isOutsideShift(start: Date, end: Date | null, clockIn: Date, clockOut: Date | null): boolean {
  return clockIn.getTime() < start.getTime() - SHIFT_WINDOW.EARLY_CLOCK_IN_MINUTES * 60_000 || (!!end && clockIn >= end) || (!!clockOut && clockOut <= start);
}

export function computeAttendanceMetrics({
  schedule,
  punches,
  now,
  absentAfter,
  dayType = "WORKDAY",
  dailyTargetMinutes,
  overtimeApprovalRequired = true,
  emptyDayStatus = "OFF",
}: AttendanceMetricsInput): AttendanceMetrics {
  const sorted = [...punches].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  const clockIns = sorted.filter((p) => p.type === "CLOCK_IN" && p.status === "ACCEPTED");
  const clockOuts = sorted.filter((p) => p.type === "CLOCK_OUT" && p.status === "ACCEPTED");

  const actualClockIn = clockIns[0]?.timestamp ?? null;
  const actualClockOut = clockOuts[clockOuts.length - 1]?.timestamp ?? null;

  let status = "ON_TIME";
  let lateMinutes = 0;
  let earlyLeaveMinutes = 0;
  let workedMinutes = 0;
  let overtimeMinutes = 0;
  const breakMinutes = schedule?.shiftPolicy?.breakMinutes ?? 0;
  const exceptionFlags: string[] = [];
  let requiresApproval = false;

  // Work on a weekly day off or a public holiday: never ABSENT, no lateness;
  // all worked minutes are rest-day / holiday work (paid at the company's rate),
  // so they are not counted again as overtime.
  const restOrHoliday = dayType === "DAY_OFF" || dayType === "HOLIDAY";
  const scheduleIsWorking = !!schedule && schedule.status !== "OFF" && schedule.status !== "LEAVE";
  const holidayWithSchedule = dayType === "HOLIDAY" && scheduleIsWorking;

  if ((!schedule && restOrHoliday) || holidayWithSchedule) {
    if (actualClockIn) {
      status = dayType === "HOLIDAY" ? "HOLIDAY_WORK" : "REST_DAY_WORK";
      exceptionFlags.push(status);
      if (actualClockOut && actualClockOut > actualClockIn) {
        workedMinutes = Math.max(0, minutesBetween(actualClockIn, actualClockOut) - breakMinutes);
      } else {
        exceptionFlags.push("MISSING_CLOCK_OUT");
        requiresApproval = true;
      }
    } else {
      status = dayType === "HOLIDAY" ? "HOLIDAY" : "OFF";
    }
    if (sorted.some(isUnexplainedOutsidePunch)) {
      exceptionFlags.push("OUTSIDE_GEOFENCE");
      requiresApproval = true;
    }
  } else if (!schedule && sorted.length > 0) {
    // Nothing is left to decide once they clocked in and out.
    status = "NO_SCHEDULE";
    requiresApproval = !(actualClockIn && actualClockOut);
    if (sorted.some(isUnexplainedOutsidePunch)) {
      exceptionFlags.push("OUTSIDE_GEOFENCE");
      requiresApproval = true;
    }
    if (actualClockIn && actualClockOut) {
      workedMinutes = Math.max(0, Math.round((actualClockOut.getTime() - actualClockIn.getTime()) / 60000) - breakMinutes);
    }
  } else if (!schedule) {
    status = emptyDayStatus;
  } else if (schedule && schedule.status === "OFF") {
    status = "OFF";
  } else if (schedule && schedule.status === "LEAVE") {
    status = "LEAVE";
  } else if (schedule && schedule.shiftPolicy) {
    const policy = schedule.shiftPolicy;
    const overtimeStartsAfter = dailyTargetMinutes && dailyTargetMinutes > 0 ? dailyTargetMinutes : policy.overtimeStartsAfterMinutes;
    if (!actualClockIn && dayType === "DAY_OFF") {
      // A shift left on the employee's own day off: nobody is absent on a day off.
      status = "OFF";
    } else if (!actualClockIn && absentAfter < now) {
      status = "ABSENT";
    } else if (actualClockIn && schedule.expectedStart) {
      // Worked at another time than the shift: recorded as usual with no
      // lateness or early leave, and flagged for the manager.
      const outsideShift = isOutsideShift(schedule.expectedStart, schedule.expectedEnd, actualClockIn, actualClockOut);
      if (outsideShift) exceptionFlags.push("OUTSIDE_SHIFT");
      const lateMs = outsideShift ? 0 : actualClockIn.getTime() - schedule.expectedStart.getTime();
      if (lateMs > policy.lateGraceMinutes * 60000) {
        lateMinutes = Math.round(lateMs / 60000);
        exceptionFlags.push("LATE");
        status = "LATE";
      }
      if (actualClockOut) {
        workedMinutes = Math.max(0, Math.round((actualClockOut.getTime() - actualClockIn.getTime()) / 60000) - breakMinutes);
        if (schedule.expectedEnd && !outsideShift) {
          const earlyMs = schedule.expectedEnd.getTime() - actualClockOut.getTime();
          if (earlyMs > policy.earlyLeaveGraceMinutes * 60000) {
            earlyLeaveMinutes = Math.round(earlyMs / 60000);
            exceptionFlags.push("EARLY_LEAVE");
            if (status === "LATE") status = "LATE_AND_EARLY_LEAVE";
            else status = "EARLY_LEAVE";
          }
        }
        if (workedMinutes > overtimeStartsAfter) {
          overtimeMinutes = workedMinutes - overtimeStartsAfter;
          exceptionFlags.push("OVERTIME");
          if (policy.requiresOvertimeApproval && overtimeApprovalRequired) requiresApproval = true;
          if (status === "ON_TIME") status = "OVERTIME";
        }
      } else {
        exceptionFlags.push("MISSING_CLOCK_OUT");
        status = "MISSING_CLOCK_OUT";
        requiresApproval = true;
      }
    }

    const outsideGeofence = sorted.some(isUnexplainedOutsidePunch);
    if (outsideGeofence) {
      exceptionFlags.push("OUTSIDE_GEOFENCE");
      requiresApproval = true;
      if (status === "ON_TIME") status = "OUTSIDE_GEOFENCE";
    }
  }

  return {
    status,
    actualClockIn,
    actualClockOut,
    lateMinutes,
    earlyLeaveMinutes,
    breakMinutes,
    workedMinutes,
    overtimeMinutes,
    exceptionFlags,
    requiresApproval,
  };
}

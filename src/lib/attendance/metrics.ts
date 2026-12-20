/**
 * Pure attendance-day calculation: lateness, early leave, worked minutes,
 * overtime and status from a schedule and the punches that belong to it.
 * No database or clock access, so it can be tested directly.
 */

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

export function computeAttendanceMetrics({ schedule, punches, now, absentAfter }: AttendanceMetricsInput): AttendanceMetrics {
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

  if (!schedule && sorted.length > 0) {
    status = "NO_SCHEDULE";
    requiresApproval = true;
    if (actualClockIn && actualClockOut) {
      workedMinutes = Math.max(0, Math.round((actualClockOut.getTime() - actualClockIn.getTime()) / 60000) - breakMinutes);
    }
  } else if (schedule && schedule.status === "OFF") {
    status = "OFF";
  } else if (schedule && schedule.status === "LEAVE") {
    status = "LEAVE";
  } else if (schedule && schedule.shiftPolicy) {
    const policy = schedule.shiftPolicy;
    if (!actualClockIn && absentAfter < now) {
      status = "ABSENT";
    } else if (actualClockIn && schedule.expectedStart) {
      const lateMs = actualClockIn.getTime() - schedule.expectedStart.getTime();
      if (lateMs > policy.lateGraceMinutes * 60000) {
        lateMinutes = Math.round(lateMs / 60000);
        exceptionFlags.push("LATE");
        status = "LATE";
      }
      if (actualClockOut) {
        workedMinutes = Math.max(0, Math.round((actualClockOut.getTime() - actualClockIn.getTime()) / 60000) - breakMinutes);
        if (schedule.expectedEnd) {
          const earlyMs = schedule.expectedEnd.getTime() - actualClockOut.getTime();
          if (earlyMs > policy.earlyLeaveGraceMinutes * 60000) {
            earlyLeaveMinutes = Math.round(earlyMs / 60000);
            exceptionFlags.push("EARLY_LEAVE");
            if (status === "LATE") status = "LATE_AND_EARLY_LEAVE";
            else status = "EARLY_LEAVE";
          }
        }
        if (workedMinutes > policy.overtimeStartsAfterMinutes) {
          overtimeMinutes = workedMinutes - policy.overtimeStartsAfterMinutes;
          exceptionFlags.push("OVERTIME");
          if (policy.requiresOvertimeApproval) requiresApproval = true;
          if (status === "ON_TIME") status = "OVERTIME";
        }
      } else {
        exceptionFlags.push("MISSING_CLOCK_OUT");
        status = "MISSING_CLOCK_OUT";
        requiresApproval = true;
      }
    }

    const outsideGeofence = sorted.some((p) => p.insideGeofence === false && p.status !== "REJECTED");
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

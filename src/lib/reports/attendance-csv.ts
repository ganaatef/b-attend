import type { Prisma } from "@prisma/client";
import type { PermissionAccessScopes } from "@/lib/auth/authorization";

export const ATTENDANCE_CSV_ROW_LIMIT = 5000;
export const attendanceCsvExceedsLimit = (rowCount: number) => rowCount > ATTENDANCE_CSV_ROW_LIMIT;

export type AttendanceCsvFilters = {
  fromKey: Date;
  toKeyExclusive: Date;
  branchId?: string | null;
  departmentId?: string | null;
};

/**
 * Attendance is recorded at a branch, so branch grants authorize that recorded
 * branch (including historical rows). Department and direct-person grants use
 * the current Employee record; AttendanceDay does not snapshot a department.
 * Always intersect the requested filters with the grant's reach.
 */
export function attendanceCsvWhere(
  companyId: string,
  scope: PermissionAccessScopes,
  filters: AttendanceCsvFilters,
): Prisma.AttendanceDayWhereInput | null {
  const and: Prisma.AttendanceDayWhereInput[] = [
    { employee: { companyId } },
    ...(filters.branchId ? [{ branchId: filters.branchId }] : []),
    ...(filters.departmentId ? [{ employee: { departmentId: filters.departmentId } }] : []),
  ];
  if (!scope.tenant) {
    const or: Prisma.AttendanceDayWhereInput[] = [];
    if (scope.branchIds.length) or.push({ branchId: { in: scope.branchIds } });
    if (scope.departmentIds.length) or.push({ employee: { departmentId: { in: scope.departmentIds } } });
    if (scope.divisionIds?.length) or.push({ employee: { divisionId: { in: scope.divisionIds } } });
    if (scope.employeeIds?.length) or.push({ employeeId: { in: scope.employeeIds } });
    // SELF does not grant access to team exports.
    if (!or.length) return null;
    and.push({ OR: or });
    if (scope.superiorIds?.length) and.push({ employeeId: { notIn: scope.superiorIds } });
  }
  return { companyId, date: { gte: filters.fromKey, lt: filters.toKeyExclusive }, AND: and };
}

type Day = {
  status: string;
  actualClockIn: Date | null;
  actualClockOut: Date | null;
  scheduledStart?: Date | null;
  scheduledEnd?: Date | null;
  workedMinutes: number;
  schedule?: { shiftPolicyId: string | null; expectedStart: Date | null; expectedEnd: Date | null } | null;
};

const WORKED_STATUSES = new Set(["ON_TIME", "LATE", "OVERTIME", "EARLY_LEAVE", "LATE_AND_EARLY_LEAVE", "REST_DAY_WORK", "HOLIDAY_WORK"]);

/** Descriptive attendance totals, not the salary engine's payable days. */
export function attendanceCsvDayCounts(day: Day) {
  return {
    planned: Boolean(day.schedule?.shiftPolicyId || (day.schedule?.expectedStart && day.schedule?.expectedEnd) || (day.scheduledStart && day.scheduledEnd)),
    present: WORKED_STATUSES.has(day.status) || (day.status === "NO_SCHEDULE" && !!day.actualClockIn && !!day.actualClockOut),
    absent: day.status === "ABSENT",
    leave: day.status === "LEAVE",
    off: day.status === "OFF" || day.status === "HOLIDAY",
    holiday: day.status === "HOLIDAY",
    restWork: day.status === "REST_DAY_WORK",
    holidayWork: day.status === "HOLIDAY_WORK",
    restWorkMinutes: day.status === "REST_DAY_WORK" ? day.workedMinutes : 0,
    holidayWorkMinutes: day.status === "HOLIDAY_WORK" ? day.workedMinutes : 0,
  };
}

export type CsvOvertimeRequest = {
  status: string;
  proposedMinutes: number | null;
  approvedMinutes: number | null;
  approvalStep: number;
  firstApprovedMinutes: number | null;
};

/** An overtime approval is its own request, not AttendanceDay.requiresApproval.
 * The final minutes eligible under the current company rules are supplied by
 * payroll's shared approval/minimum helpers (before statutory caps or pay). */
export function overtimeCsvFacts(
  recordedMinutes: number,
  request: CsvOvertimeRequest | undefined,
  approvalRequired: boolean,
  eligibleMinutes: number,
) {
  return {
    recordedMinutes,
    proposedMinutes: request?.proposedMinutes ?? null,
    approvedMinutes: request?.status === "APPROVED" ? request.approvedMinutes ?? request.proposedMinutes : null,
    managerApprovedMinutes: request?.firstApprovedMinutes ?? null,
    approvalStatus: request?.status ?? (approvalRequired && recordedMinutes > 0 ? "NOT_REQUESTED" : "NOT_REQUIRED"),
    approvalStep: request?.status === "PENDING" ? request.approvalStep : null,
    approvalRequired: approvalRequired && recordedMinutes > 0 ? "YES" : "NO",
    eligibleMinutes,
  };
}

export function emptyAttendanceCsvSummary() {
  return {
    attendanceDays: 0, scheduledDays: 0, presentDays: 0, absentDays: 0, leaveDays: 0, offDays: 0, holidayDays: 0,
    restWorkDays: 0, holidayWorkDays: 0, restWorkMinutes: 0, holidayWorkMinutes: 0, lateDays: 0,
    lateMinutes: 0, earlyLeaveMinutes: 0, workedMinutes: 0,
    recordedMinutes: 0, approvedMinutes: 0, eligibleMinutes: 0, overtimePendingDays: 0, overtimeMissingRequestDays: 0,
    missingClockOutCount: 0, outsideGeofenceCount: 0, attendanceReviewDays: 0, attendanceNoReviewFlagDays: 0,
  };
}

export type AttendanceCsvSummary = ReturnType<typeof emptyAttendanceCsvSummary>;

export function accumulateAttendanceCsv(
  summary: AttendanceCsvSummary,
  day: Day & { lateMinutes: number; earlyLeaveMinutes: number; exceptionFlags: string | null; requiresApproval: boolean },
  overtime: ReturnType<typeof overtimeCsvFacts>,
) {
  const c = attendanceCsvDayCounts(day);
  summary.attendanceDays++;
  summary.scheduledDays += Number(c.planned);
  summary.presentDays += Number(c.present);
  summary.absentDays += Number(c.absent);
  summary.leaveDays += Number(c.leave);
  summary.offDays += Number(c.off);
  summary.holidayDays += Number(c.holiday);
  summary.restWorkDays += Number(c.restWork);
  summary.holidayWorkDays += Number(c.holidayWork);
  summary.restWorkMinutes += c.restWorkMinutes;
  summary.holidayWorkMinutes += c.holidayWorkMinutes;
  summary.lateDays += Number(day.status === "LATE" || day.status === "LATE_AND_EARLY_LEAVE");
  summary.lateMinutes += day.lateMinutes;
  summary.earlyLeaveMinutes += day.earlyLeaveMinutes;
  summary.workedMinutes += day.workedMinutes;
  summary.recordedMinutes += overtime.recordedMinutes;
  summary.approvedMinutes += overtime.approvedMinutes ?? 0;
  summary.eligibleMinutes += overtime.eligibleMinutes;
  summary.overtimePendingDays += Number(overtime.approvalStatus === "PENDING");
  summary.overtimeMissingRequestDays += Number(overtime.approvalRequired === "YES" && (overtime.approvalStatus === "NOT_REQUESTED" || overtime.approvalStatus === "CANCELLED"));
  summary.missingClockOutCount += Number(day.status === "MISSING_CLOCK_OUT");
  summary.outsideGeofenceCount += Number(day.status === "OUTSIDE_GEOFENCE" || !!day.exceptionFlags?.includes("OUTSIDE_GEOFENCE"));
  summary.attendanceReviewDays += Number(day.requiresApproval);
  summary.attendanceNoReviewFlagDays += Number(!day.requiresApproval);
}

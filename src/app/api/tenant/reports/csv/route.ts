/**
 * GET /api/tenant/reports/csv?type=...&from=...&to=...&branchId=...&departmentId=...
 *
 * Attendance reports, not final salary or payment files. Includes only rows
 * covered by the caller's live reports.export permission.
 */
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { exportError } from "@/lib/export-access";
import { logTenantEvent } from "@/lib/auth/audit";
import { toCsv, csvFilename, formatDate, formatTime, type CsvColumn, type CsvRow } from "@/lib/csv";
import { isYmd, tenantDateRange } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { applyOvertimeApprovals, overtimeRequestPolicy, shiftUsesRequests } from "@/lib/attendance/overtime-requests";
import { companyPayRulesFrom, eligibleOvertimeDays } from "@/lib/hr/work-pay-rules";
import {
  ATTENDANCE_CSV_ROW_LIMIT, attendanceCsvExceedsLimit, attendanceCsvWhere, overtimeCsvFacts,
  accumulateAttendanceCsv, emptyAttendanceCsvSummary, type CsvOvertimeRequest,
} from "@/lib/reports/attendance-csv";

const REPORT_TYPES = new Set(["daily", "monthly", "exceptions", "overtime", "branch", "payroll"]);

const personColumns: CsvColumn[] = [
  { key: "employeeCode", label: "Employee Code" },
  { key: "employeeName", label: "Employee Name" },
];

const overtimeColumns: CsvColumn[] = [
  { key: "recordedMinutes", label: "Recorded overtime (min)" },
  { key: "proposedMinutes", label: "Requested overtime (min)" },
  { key: "managerApprovedMinutes", label: "First-step approved overtime (min)" },
  { key: "approvedMinutes", label: "Final approved overtime (min)" },
  { key: "approvalStatus", label: "Overtime request status" },
  { key: "approvalStep", label: "Pending approval step" },
  { key: "approvalRequired", label: "Overtime approval required under current rule" },
  { key: "eligibleMinutes", label: "Eligible overtime under current rules (min, before statutory caps)" },
];

const totalColumns: CsvColumn[] = [
  { key: "attendanceDays", label: "Attendance records" },
  { key: "scheduledDays", label: "Planned shift records" },
  { key: "presentDays", label: "Present days (incl. rest/holiday work)" },
  { key: "absentDays", label: "Absent days" },
  { key: "leaveDays", label: "Leave days" },
  { key: "offDays", label: "Off/public holiday days (no work)" },
  { key: "holidayDays", label: "Public holiday days (no work)" },
  { key: "restWorkDays", label: "Rest-day work days" },
  { key: "restWorkMinutes", label: "Rest-day work (min)" },
  { key: "holidayWorkDays", label: "Public holiday work days" },
  { key: "holidayWorkMinutes", label: "Public holiday work (min)" },
  { key: "lateDays", label: "Late days" },
  { key: "lateMinutes", label: "Total late (min)" },
  { key: "earlyLeaveMinutes", label: "Total early leave (min)" },
  { key: "workedHours", label: "Total worked (hours)" },
  { key: "recordedMinutes", label: "Total recorded overtime (min)" },
  { key: "approvedMinutes", label: "Total final approved overtime (min)" },
  { key: "eligibleMinutes", label: "Total eligible overtime under current rules (min, before statutory caps)" },
  { key: "overtimePendingDays", label: "Overtime requests pending (days)" },
  { key: "overtimeMissingRequestDays", label: "Overtime approval required but no effective request (days)" },
  { key: "missingClockOutCount", label: "Missing clock-out count" },
  { key: "outsideGeofenceCount", label: "Outside geofence count" },
  { key: "attendanceReviewDays", label: "Attendance records flagged for review" },
  { key: "attendanceNoReviewFlagDays", label: "Attendance records without review flag (not approval count)" },
];

export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session?.tenantId || session.kind !== "tenant") return exportError(req, "UNAUTHORIZED");
    const companyId = session.tenantId;
    const scope = await getPermissionAccessScopes({ companyId, userId: session.sub, legacyRole: session.role, permission: "reports.export" });
    const url = new URL(req.url);
    const requestedType = url.searchParams.get("type") ?? "daily";
    // Preserve the original attendance-export URL as an explicit alias. It
    // uses the daily report and goes through the exact same scope/row checks.
    const type = requestedType === "attendance" ? "daily" : requestedType;
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const branchId = url.searchParams.get("branchId") || null;
    const departmentId = url.searchParams.get("departmentId") || null;
    if (!REPORT_TYPES.has(type)) return exportError(req, "INVALID_REPORT");
    if ((from && !isYmd(from)) || (to && !isYmd(to))) return exportError(req, "INVALID_DATE_RANGE");

    const timeZone = await getCompanyTimeZone(companyId);
    const { fromYmd: fromStr, toYmd: toStr, fromKey, toKeyExclusive } = tenantDateRange(from, to, timeZone);
    if (fromKey >= toKeyExclusive) return exportError(req, "INVALID_DATE_RANGE");

    const where = attendanceCsvWhere(companyId, scope, { fromKey, toKeyExclusive, branchId, departmentId });
    if (!where) return exportError(req, "FORBIDDEN");

    const attendance = await db.attendanceDay.findMany({
      where,
      select: {
        id: true, date: true, employeeId: true, branchId: true,
        status: true, exceptionFlags: true, requiresApproval: true,
        scheduledStart: true, scheduledEnd: true, actualClockIn: true, actualClockOut: true,
        lateMinutes: true, earlyLeaveMinutes: true, workedMinutes: true, overtimeMinutes: true,
        employee: { select: { employeeCode: true, fullName: true, department: { select: { name: true } } } },
        branch: { select: { name: true } },
        schedule: { select: { shiftPolicyId: true, expectedStart: true, expectedEnd: true, shiftPolicy: { select: { name: true } } } },
      },
      orderBy: [{ date: "asc" }, { employee: { employeeCode: "asc" } }, { id: "asc" }],
      take: ATTENDANCE_CSV_ROW_LIMIT + 1,
    });
    // Exports must never claim to be complete after selecting only 5,000
    // records. Refuse the whole CSV so a user can safely narrow the filters.
    if (attendanceCsvExceedsLimit(attendance.length)) return exportError(req, "TOO_MANY_ROWS");

    const employeeIds = [...new Set(attendance.map((a) => a.employeeId))];
    const [settings, requests] = await Promise.all([
      db.companySettings.findUnique({
        where: { companyId },
        select: { overtimeEnabled: true, requireApprovalOvertime: true, overtimeMinMinutes: true, overtimeRequestMode: true, overtimeApproverLevel: true, overtimeRequestsFrom: true, overtimeApprovalSteps: true },
      }),
      employeeIds.length
        ? db.approvalRequest.findMany({
            where: { companyId, employeeId: { in: employeeIds }, type: "OVERTIME", date: { gte: fromKey, lt: toKeyExclusive } },
            select: { employeeId: true, date: true, status: true, proposedMinutes: true, approvedMinutes: true, firstApprovedMinutes: true, approvalStep: true },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          })
        : Promise.resolve([]),
    ]);
    const policy = overtimeRequestPolicy(settings);
    const company = companyPayRulesFrom(settings);
    const requestKey = (employeeId: string, date: Date) => `${employeeId}:${formatDate(date)}`;
    const byDay = new Map<string, CsvOvertimeRequest & { date: Date }>();
    for (const request of requests) {
      if (!request.date) continue;
      const key = requestKey(request.employeeId, request.date);
      const prior = byDay.get(key);
      // Prefer the latest non-cancelled request; preserve a cancelled request
      // only when no active/decided replacement exists.
      if (!prior || (prior.status === "CANCELLED" && request.status !== "CANCELLED")) byDay.set(key, { ...request, date: request.date });
    }

    // The same approval and company minimum rules payroll uses. This is
    // eligible time, not a claim about salary, a statutory daily cap, or a
    // past locked payroll run.
    const overtime = new Map(attendance.map((day) => {
      const request = byDay.get(requestKey(day.employeeId, day.date));
      const adjusted = applyOvertimeApprovals([day], request ? [request] : [], policy).days;
      const eligible = eligibleOvertimeDays(adjusted, company).reduce((sum, item) => sum + item.overtimeMinutes, 0);
      return [day.id, overtimeCsvFacts(day.overtimeMinutes, request, shiftUsesRequests(policy, day), eligible)] as const;
    }));

    let columns: CsvColumn[] = [];
    let rows: CsvRow[] = [];
    let prefix = "report";
    const dailyBase = (a: (typeof attendance)[number]) => ({
      date: formatDate(a.date), employeeCode: a.employee.employeeCode,
      employeeName: a.employee.fullName, branch: a.branch?.name ?? "",
      department: a.employee.department?.name ?? "",
      status: a.status, exceptionFlags: a.exceptionFlags ?? "",
      lateMinutes: a.lateMinutes, earlyLeaveMinutes: a.earlyLeaveMinutes,
      workedMinutes: a.workedMinutes, requiresApproval: a.requiresApproval ? "YES" : "NO",
      ...overtime.get(a.id)!,
    });

    if (type === "daily") {
      prefix = "daily-attendance";
      columns = [
        { key: "date", label: "Date" }, ...personColumns,
        { key: "branch", label: "Recorded branch" }, { key: "department", label: "Current department" },
        { key: "shift", label: "Shift" }, { key: "scheduledStart", label: "Scheduled start" },
        { key: "scheduledEnd", label: "Scheduled end" }, { key: "clockIn", label: "Clock in" },
        { key: "clockOut", label: "Clock out" }, { key: "lateMinutes", label: "Late (min)" },
        { key: "earlyLeaveMinutes", label: "Early leave (min)" }, { key: "workedMinutes", label: "Worked (min)" },
        ...overtimeColumns, { key: "status", label: "Status" }, { key: "exceptionFlags", label: "Exceptions" },
        { key: "requiresApproval", label: "Attendance needs review" },
      ];
      rows = attendance.map((a) => ({
        ...dailyBase(a), shift: a.schedule?.shiftPolicy?.name ?? "", scheduledStart: formatTime(a.scheduledStart, timeZone),
        scheduledEnd: formatTime(a.scheduledEnd, timeZone), clockIn: formatTime(a.actualClockIn, timeZone),
        clockOut: formatTime(a.actualClockOut, timeZone),
      }));
    } else if (type === "exceptions") {
      prefix = "exceptions";
      columns = [
        { key: "date", label: "Date" }, ...personColumns, { key: "branch", label: "Recorded branch" },
        { key: "status", label: "Status" }, { key: "exceptionFlags", label: "Exceptions" },
        { key: "lateMinutes", label: "Late (min)" }, { key: "earlyLeaveMinutes", label: "Early leave (min)" },
        ...overtimeColumns, { key: "requiresApproval", label: "Attendance needs review" },
      ];
      rows = attendance.filter((a) => a.requiresApproval || a.exceptionFlags || ["LATE", "LATE_AND_EARLY_LEAVE", "EARLY_LEAVE", "MISSING_CLOCK_OUT", "OUTSIDE_GEOFENCE", "NO_SCHEDULE", "ABSENT", "PENDING_APPROVAL"].includes(a.status)).map(dailyBase);
    } else if (type === "overtime") {
      prefix = "overtime";
      columns = [
        { key: "date", label: "Date" }, ...personColumns,
        { key: "branch", label: "Recorded branch" }, { key: "department", label: "Current department" },
        { key: "status", label: "Attendance status" }, { key: "workedMinutes", label: "Worked (min)" },
        { key: "restWorkMinutes", label: "Rest-day work (min)" },
        { key: "holidayWorkMinutes", label: "Public holiday work (min)" },
        ...overtimeColumns, { key: "requiresApproval", label: "Attendance needs review (separate)" },
      ];
      rows = attendance.filter((a) => a.overtimeMinutes > 0 || byDay.has(requestKey(a.employeeId, a.date)) || a.status === "REST_DAY_WORK" || a.status === "HOLIDAY_WORK").map((a) => ({
        ...dailyBase(a),
        restWorkMinutes: a.status === "REST_DAY_WORK" ? a.workedMinutes : 0,
        holidayWorkMinutes: a.status === "HOLIDAY_WORK" ? a.workedMinutes : 0,
      }));
    } else {
      const byBranch = type === "branch";
      prefix = byBranch ? "branch-attendance" : type === "payroll" ? "payroll-attendance-inputs" : "monthly-summary";
      const totals = new Map<string, {
        employeeCode: string; employeeName: string; department: string; branches: Set<string>;
        summary: ReturnType<typeof emptyAttendanceCsvSummary>;
      }>();
      for (const a of attendance) {
        const key = byBranch ? a.branchId ?? "none" : a.employeeId;
        const group = totals.get(key) ?? {
          employeeCode: a.employee.employeeCode, employeeName: a.employee.fullName,
          department: a.employee.department?.name ?? "", branches: new Set<string>(),
          summary: emptyAttendanceCsvSummary(),
        };
        group.branches.add(a.branch?.name ?? "—");
        accumulateAttendanceCsv(group.summary, a, overtime.get(a.id)!);
        totals.set(key, group);
      }
      columns = [
        ...(byBranch ? [] : personColumns), { key: "branch", label: byBranch ? "Recorded branch" : "Recorded branches in this report" },
        ...(byBranch ? [] : [{ key: "department", label: "Current department" }]), ...totalColumns,
      ];
      rows = [...totals.values()].map((group) => ({
        employeeCode: group.employeeCode, employeeName: group.employeeName, department: group.department,
        branch: [...group.branches].join("; "), ...group.summary, workedHours: (group.summary.workedMinutes / 60).toFixed(2),
      }));
    }

    const csv = toCsv(rows, columns);
    const filename = csvFilename(prefix, { from: fromStr, to: toStr });
    await logTenantEvent({
      companyId, actorId: session.sub, actorEmail: session.email,
      action: "CSV_EXPORTED", entityType: "Report", entityId: type,
      reason: `${type} report ${fromStr} to ${toStr}${branchId ? ` branch=${branchId}` : ""}${departmentId ? ` department=${departmentId}` : ""}`,
    });
    await db.reportExportLog.create({
      data: {
        companyId, reportType: type, filters: JSON.stringify({ from: fromStr, to: toStr, branchId, departmentId }),
        rowCount: rows.length, fileName: filename, exportedById: session.sub, exportedByEmail: session.email,
      },
    });
    return new NextResponse(csv, {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

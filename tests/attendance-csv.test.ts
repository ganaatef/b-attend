import { describe, expect, it } from "vitest";
import {
  ATTENDANCE_CSV_ROW_LIMIT, attendanceCsvExceedsLimit, attendanceCsvWhere, attendanceCsvDayCounts,
  overtimeCsvFacts, emptyAttendanceCsvSummary, accumulateAttendanceCsv,
} from "@/lib/reports/attendance-csv";

const scope = { tenant: false, branchIds: [], departmentIds: [], self: false };
const fromKey = new Date("2026-12-01");
const toKeyExclusive = new Date("2027-01-01");
const filters = { fromKey, toKeyExclusive };

describe("attendance report scope", () => {
  it("rejects no report permission and SELF-only grants", () => {
    expect(attendanceCsvWhere("co", scope, filters)).toBeNull();
    expect(attendanceCsvWhere("co", { ...scope, self: true }, filters)).toBeNull();
  });

  it("intersects selected branch and department with permission scope, always in the same tenant", () => {
    const where = attendanceCsvWhere("co", { ...scope, branchIds: ["a"] }, { ...filters, branchId: "b", departmentId: "d" });
    expect(where).toEqual({
      companyId: "co", date: { gte: fromKey, lt: toKeyExclusive },
      AND: [{ employee: { companyId: "co" } }, { branchId: "b" }, { employee: { departmentId: "d" } }, { OR: [{ branchId: { in: ["a"] } }] }],
    });
    // Branch b remains an explicit filter and can never replace the grant for a.
  });

  it("supports department and branch grants independently, plus explicit filter intersection", () => {
    expect(attendanceCsvWhere("co", { ...scope, branchIds: ["a"], departmentIds: ["d"], superiorIds: ["boss"] }, { ...filters, branchId: "a" })).toEqual({
      companyId: "co", date: { gte: fromKey, lt: toKeyExclusive },
      AND: [{ employee: { companyId: "co" } }, { branchId: "a" }, { OR: [{ branchId: { in: ["a"] } }, { employee: { departmentId: { in: ["d"] } } }] }, { employeeId: { notIn: ["boss"] } }],
    });
    expect(attendanceCsvWhere("co", { ...scope, tenant: true }, { ...filters, departmentId: "d" })).toEqual({
      companyId: "co", date: { gte: fromKey, lt: toKeyExclusive },
      AND: [{ employee: { companyId: "co" } }, { employee: { departmentId: "d" } }],
    });
  });

  it("refuses the whole report after the explicit limit, including the extra probe row", () => {
    expect(attendanceCsvExceedsLimit(ATTENDANCE_CSV_ROW_LIMIT)).toBe(false);
    expect(attendanceCsvExceedsLimit(ATTENDANCE_CSV_ROW_LIMIT + 1)).toBe(true);
  });
});

const day = { actualClockIn: new Date("2026-12-10T07:00Z"), actualClockOut: new Date("2026-12-10T16:00Z"), workedMinutes: 540, lateMinutes: 0, earlyLeaveMinutes: 0, requiresApproval: false, exceptionFlags: null };

describe("attendance records and actual overtime approval facts", () => {
  it("does not call incomplete unscheduled work present, and distinguishes worked holidays from days off", () => {
    expect(attendanceCsvDayCounts({ ...day, status: "NO_SCHEDULE", actualClockOut: null }).present).toBe(false);
    expect(attendanceCsvDayCounts({ ...day, status: "NO_SCHEDULE" }).present).toBe(true);
    expect(attendanceCsvDayCounts({ ...day, status: "REST_DAY_WORK" })).toMatchObject({ present: true, off: false, restWork: true, restWorkMinutes: 540 });
    expect(attendanceCsvDayCounts({ ...day, status: "HOLIDAY_WORK" })).toMatchObject({ present: true, off: false, holidayWork: true, holidayWorkMinutes: 540 });
    expect(attendanceCsvDayCounts({ ...day, status: "HOLIDAY" })).toMatchObject({ present: false, off: true, holiday: true });
  });

  it("distinguishes pending manager-approved time from final approval", () => {
    expect(overtimeCsvFacts(121, { status: "PENDING", proposedMinutes: 121, approvedMinutes: null, firstApprovedMinutes: 90, approvalStep: 2 }, true, 0)).toEqual({
      recordedMinutes: 121, proposedMinutes: 121, approvedMinutes: null, managerApprovedMinutes: 90, approvalStatus: "PENDING", approvalStep: 2, approvalRequired: "YES", eligibleMinutes: 0,
    });
    expect(overtimeCsvFacts(121, { status: "APPROVED", proposedMinutes: 121, approvedMinutes: 90, firstApprovedMinutes: 90, approvalStep: 2 }, true, 90)).toMatchObject({
      recordedMinutes: 121, approvedMinutes: 90, approvalStatus: "APPROVED", approvalStep: null, eligibleMinutes: 90,
    });
  });

  it("never calls missing, rejected or not-required requests approved", () => {
    expect(overtimeCsvFacts(60, undefined, true, 0)).toMatchObject({ approvalStatus: "NOT_REQUESTED", approvedMinutes: null, eligibleMinutes: 0 });
    expect(overtimeCsvFacts(60, undefined, false, 60)).toMatchObject({ approvalStatus: "NOT_REQUIRED", approvedMinutes: null, eligibleMinutes: 60 });
    expect(overtimeCsvFacts(60, { status: "REJECTED", proposedMinutes: 60, approvedMinutes: null, firstApprovedMinutes: null, approvalStep: 1 }, true, 0)).toMatchObject({ approvalStatus: "REJECTED", approvedMinutes: null, eligibleMinutes: 0 });
  });

  it("keeps attendance review flags, approved minutes, eligible minutes and premium work separate in summary totals", () => {
    const totals = emptyAttendanceCsvSummary();
    accumulateAttendanceCsv(totals, { ...day, status: "OVERTIME" }, overtimeCsvFacts(120, undefined, true, 0));
    accumulateAttendanceCsv(totals, { ...day, status: "REST_DAY_WORK", requiresApproval: true }, overtimeCsvFacts(0, undefined, false, 0));
    accumulateAttendanceCsv(totals, { ...day, status: "HOLIDAY_WORK" }, overtimeCsvFacts(0, undefined, false, 0));
    accumulateAttendanceCsv(totals, { ...day, status: "NO_SCHEDULE", actualClockOut: null }, overtimeCsvFacts(0, undefined, false, 0));
    expect(totals).toMatchObject({
      attendanceDays: 4, scheduledDays: 0, presentDays: 3, restWorkDays: 1, holidayWorkDays: 1, restWorkMinutes: 540, holidayWorkMinutes: 540,
      attendanceReviewDays: 1, attendanceNoReviewFlagDays: 3, recordedMinutes: 120, approvedMinutes: 0, eligibleMinutes: 0, overtimeMissingRequestDays: 1,
    });
  });
});

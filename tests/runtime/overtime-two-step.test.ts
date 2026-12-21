/**
 * Overtime two-step approval and edited minutes, on synthetic data (local
 * database only): manager first, then HR; HR deciding directly; the manager
 * cannot give the final step; rejections at either step are final; approved
 * minutes can be lowered but never raised; payroll pays the final minutes.
 * Also the shared manual submit used by the web form and the mobile app.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { decideOvertimeRequest, validApprovedMinutes } from "@/lib/attendance/overtime-decisions";
import { submitOvertimeRequest } from "@/lib/attendance/overtime-submit";
import { summarizeAttendanceForPayroll } from "@/lib/hr/payroll";
import { dayKeyFromYmd, shiftInstants } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const TZ = "Africa/Cairo";
const HASH = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const FROM = new Date("2026-10-01T00:00:00Z");
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

let companyId: string;
let deptId: string;
let branchId: string;
let policyId: string;
let employeeId: string;
let employeeUserId: string;
let managerUserId: string;
let hrUserId: string;

const manager = () => ({ userId: managerUserId, role: "EMPLOYEE", email: "m@two.test" });
const hr = () => ({ userId: hrUserId, role: "HR_ADMIN", email: "hr@two.test" });

async function shift(ymd: string, clockOut: string) {
  const { expectedStart, expectedEnd } = shiftInstants(ymd, "09:00", "17:00", TZ);
  const schedule = await db.schedule.create({
    data: { companyId, employeeId, branchId, date: dayKeyFromYmd(ymd), shiftPolicyId: policyId, expectedStart, expectedEnd },
  });
  await db.punch.create({ data: { companyId, employeeId, branchId, scheduleId: schedule.id, type: "CLOCK_IN", timestamp: expectedStart, status: "ACCEPTED" } });
  await db.punch.create({
    data: { companyId, employeeId, branchId, scheduleId: schedule.id, type: "CLOCK_OUT", timestamp: shiftInstants(ymd, clockOut, clockOut, TZ).expectedStart, status: "ACCEPTED" },
  });
  await recalculateAttendanceDay({ employeeId, date: dayKeyFromYmd(ymd), timeZone: TZ });
  const request = await db.approvalRequest.findFirst({ where: { companyId, employeeId, type: "OVERTIME", date: dayKeyFromYmd(ymd) } });
  return request;
}

beforeAll(async () => {
  const company = await db.tenant.create({
    data: { name: "two", slug: `ot2-${suffix}`, ownerEmail: `owner-${suffix}@two.test`, ownerName: "Owner", ownerPhone: "+201000000000", status: "ACTIVE" },
  });
  companyId = company.id;
  await db.companySettings.create({
    data: {
      companyId,
      timezone: TZ,
      overtimeEnabled: true,
      requireApprovalOvertime: true,
      overtimeMinMinutes: 30,
      overtimeRequestMode: "AUTO",
      overtimeApproverLevel: "DEPARTMENT",
      overtimeApprovalSteps: 2,
      overtimeRequestsFrom: FROM,
    },
  });
  const [dept, branch] = await Promise.all([
    db.department.create({ data: { companyId, name: "Floor" } }),
    db.branch.create({ data: { companyId, name: "Main", code: `T-${suffix}`, status: "ACTIVE" } }),
  ]);
  deptId = dept.id;
  branchId = branch.id;
  policyId = (await db.shiftPolicy.create({ data: { companyId, name: "Day", startTime: "09:00", endTime: "17:00", overtimeStartsAfterMinutes: 480 } })).id;
  employeeId = (await db.employee.create({ data: { companyId, employeeCode: `T-${suffix}`, fullName: "Two Step", departmentId: deptId, branchId, status: "ACTIVE" } })).id;
  const user = (role: string, name: string, extra: object = {}) =>
    db.user.create({ data: { companyId, name, email: `${name}-${suffix}@two.test`, passwordHash: HASH, role: role as never, ...extra } });
  employeeUserId = (await user("EMPLOYEE", "staff", { employeeId })).id;
  managerUserId = (await user("EMPLOYEE", "floor-manager")).id;
  hrUserId = (await user("HR_ADMIN", "hr")).id;
  const role = await db.tenantRole.create({
    data: {
      companyId,
      code: `TWO_APPROVER_${suffix.replaceAll("-", "_").toUpperCase()}`,
      name: "Department approver",
      isSystem: false,
      permissions: { create: { companyId, permissionKey: "attendance.approve" } },
    },
  });
  await db.userRoleAssignment.create({ data: { companyId, userId: managerUserId, roleId: role.id, scopeType: "DEPARTMENT", scopeId: deptId, scopeKey: deptId } });
});

afterAll(async () => {
  if (companyId) {
    await db.notification.deleteMany({ where: { companyId } });
    await db.auditLog.deleteMany({ where: { companyId } });
    await db.approvalRequest.deleteMany({ where: { companyId } });
    await db.attendanceDay.deleteMany({ where: { companyId } });
    await db.punch.deleteMany({ where: { companyId } });
    await db.schedule.deleteMany({ where: { companyId } });
    await db.userRoleAssignment.deleteMany({ where: { companyId } });
    await db.tenantRolePermission.deleteMany({ where: { companyId } });
    await db.tenantRole.deleteMany({ where: { companyId } });
    await db.user.deleteMany({ where: { companyId } });
    await db.employee.deleteMany({ where: { companyId } });
    await db.shiftPolicy.deleteMany({ where: { companyId } });
    await db.branch.deleteMany({ where: { companyId } });
    await db.department.deleteMany({ where: { companyId } });
    await db.companySettings.deleteMany({ where: { companyId } });
    await db.tenant.delete({ where: { id: companyId } });
  }
  await db.$disconnect();
});

describe("approved minutes", () => {
  it("accepts 1..recorded, defaults to recorded, refuses more or zero", () => {
    expect(validApprovedMinutes(undefined, 45)).toBe(45);
    expect(validApprovedMinutes(30, 45)).toBe(30);
    expect(validApprovedMinutes(45, 45)).toBe(45);
    expect(validApprovedMinutes(46, 45)).toBeNull();
    expect(validApprovedMinutes(0, 45)).toBeNull();
    expect(validApprovedMinutes(12.5, 45)).toBeNull();
  });
});

describe("two-step overtime approval", () => {
  it("manager approves 30 of 45: request waits for HR, HR is told, employee is not", async () => {
    const request = await shift("2026-10-05", "17:45");
    expect(request?.proposedMinutes).toBe(45);
    const result = await decideOvertimeRequest({ companyId, actor: manager(), requestId: request!.id, decision: "APPROVED", minutes: 30 });
    expect(result).toMatchObject({ ok: true, outcome: "SENT_TO_HR", minutes: 30 });
    const after = await db.approvalRequest.findUniqueOrThrow({ where: { id: request!.id } });
    expect(after.status).toBe("PENDING");
    expect(after.approvalStep).toBe(2);
    expect(after.firstApprovedById).toBe(managerUserId);
    expect(after.firstApprovedMinutes).toBe(30);
    expect(after.approvedMinutes).toBeNull();
    const hrNote = await db.notification.findFirst({ where: { companyId, userId: hrUserId, eventType: "OVERTIME_AWAITING_HR" } });
    expect(hrNote?.link).toBe(`/approvals/${request!.id}`);
    expect(await db.notification.count({ where: { companyId, userId: employeeUserId } })).toBe(0);
  });

  it("the manager cannot give the final step", async () => {
    const request = await db.approvalRequest.findFirstOrThrow({ where: { companyId, date: dayKeyFromYmd("2026-10-05") } });
    const again = await decideOvertimeRequest({ companyId, actor: manager(), requestId: request.id, decision: "APPROVED" });
    expect(again).toEqual({ ok: false, error: "WAITING_FOR_HR" });
  });

  it("payroll counts a request waiting for HR as pending, not paid", async () => {
    const summary = await summarizeAttendanceForPayroll(employeeId, companyId, 2026, 10);
    expect(summary.overtimePendingDays).toBe(1);
    expect((summary.overtimeDays ?? []).reduce((sum, d) => sum + d.overtimeMinutes, 0)).toBe(0);
  });

  it("HR cannot approve more than recorded", async () => {
    const request = await db.approvalRequest.findFirstOrThrow({ where: { companyId, date: dayKeyFromYmd("2026-10-05") } });
    const result = await decideOvertimeRequest({ companyId, actor: hr(), requestId: request.id, decision: "APPROVED", minutes: 60 });
    expect(result).toEqual({ ok: false, error: "MINUTES_INVALID" });
  });

  it("HR's final approval keeps the manager's 30 minutes by default; the employee is told", async () => {
    const request = await db.approvalRequest.findFirstOrThrow({ where: { companyId, date: dayKeyFromYmd("2026-10-05") } });
    const result = await decideOvertimeRequest({ companyId, actor: hr(), requestId: request.id, decision: "APPROVED" });
    expect(result).toMatchObject({ ok: true, outcome: "APPROVED", minutes: 30 });
    const after = await db.approvalRequest.findUniqueOrThrow({ where: { id: request.id } });
    expect(after.status).toBe("APPROVED");
    expect(after.approvedById).toBe(hrUserId);
    expect(after.approvedMinutes).toBe(30);
    const note = await db.notification.findFirst({ where: { companyId, userId: employeeUserId, eventType: "OVERTIME_APPROVED" } });
    expect(JSON.parse(note!.body).minutes).toBe(30);
  });

  it("HR deciding at the first step approves directly (management override)", async () => {
    const request = await shift("2026-10-06", "17:40");
    const result = await decideOvertimeRequest({ companyId, actor: hr(), requestId: request!.id, decision: "APPROVED", minutes: 35 });
    expect(result).toMatchObject({ ok: true, outcome: "APPROVED", minutes: 35 });
    const after = await db.approvalRequest.findUniqueOrThrow({ where: { id: request!.id } });
    expect(after.status).toBe("APPROVED");
    expect(after.firstApprovedById).toBeNull();
    const audit = await db.auditLog.findFirst({ where: { companyId, entityId: request!.id, action: "APPROVAL_APPROVED" } });
    expect(JSON.parse(String(audit?.afterData)).override).toBe(true);
  });

  it("a manager's rejection is final", async () => {
    const request = await shift("2026-10-07", "17:50");
    const result = await decideOvertimeRequest({ companyId, actor: manager(), requestId: request!.id, decision: "REJECTED", notes: "Not planned" });
    expect(result).toMatchObject({ ok: true, outcome: "REJECTED" });
    const after = await db.approvalRequest.findUniqueOrThrow({ where: { id: request!.id } });
    expect(after.status).toBe("REJECTED");
    expect(after.approvalStep).toBe(1);
  });

  it("HR can reject after the manager approved, with a reason", async () => {
    const request = await shift("2026-10-08", "18:00");
    await decideOvertimeRequest({ companyId, actor: manager(), requestId: request!.id, decision: "APPROVED" });
    const noReason = await decideOvertimeRequest({ companyId, actor: hr(), requestId: request!.id, decision: "REJECTED" });
    expect(noReason).toEqual({ ok: false, error: "REASON_REQUIRED" });
    const result = await decideOvertimeRequest({ companyId, actor: hr(), requestId: request!.id, decision: "REJECTED", notes: "Budget closed" });
    expect(result).toMatchObject({ ok: true, outcome: "REJECTED" });
    const after = await db.approvalRequest.findUniqueOrThrow({ where: { id: request!.id } });
    expect(after.status).toBe("REJECTED");
    expect(after.rejectedById).toBe(hrUserId);
    expect(after.firstApprovedById).toBe(managerUserId);
  });

  it("payroll pays only the final approved minutes", async () => {
    const summary = await summarizeAttendanceForPayroll(employeeId, companyId, 2026, 10);
    const byDay = Object.fromEntries((summary.overtimeDays ?? []).map((d) => [d.date.toISOString().slice(0, 10), d.overtimeMinutes]));
    expect(byDay["2026-10-05"]).toBe(30);
    expect(byDay["2026-10-06"]).toBe(35);
    expect(byDay["2026-10-07"]).toBeUndefined();
    expect(byDay["2026-10-08"]).toBeUndefined();
  });

  it("one-step companies keep the manager's decision final", async () => {
    await db.companySettings.update({ where: { companyId }, data: { overtimeApprovalSteps: 1 } });
    const request = await shift("2026-10-09", "17:40");
    const result = await decideOvertimeRequest({ companyId, actor: manager(), requestId: request!.id, decision: "APPROVED" });
    expect(result).toMatchObject({ ok: true, outcome: "APPROVED", minutes: 40 });
    await db.companySettings.update({ where: { companyId }, data: { overtimeApprovalSteps: 2 } });
  });
});

describe("manual overtime request (web and app)", () => {
  it("asks once per day, refuses a duplicate and a day under the minimum", async () => {
    await db.companySettings.update({ where: { companyId }, data: { overtimeRequestMode: "MANUAL" } });
    expect(await shift("2026-10-12", "17:50")).toBeNull();
    const ok = await submitOvertimeRequest({ companyId, actor: { userId: employeeUserId, email: "s@two.test" }, employee: { id: employeeId, branchId }, ymd: "2026-10-12", reason: "Inventory count" });
    expect(ok).toMatchObject({ ok: true, minutes: 50 });
    const dup = await submitOvertimeRequest({ companyId, actor: { userId: employeeUserId, email: "s@two.test" }, employee: { id: employeeId, branchId }, ymd: "2026-10-12", reason: "Again" });
    expect(dup).toEqual({ ok: false, error: "OVERTIME_DUPLICATE" });
    await shift("2026-10-13", "17:10");
    const small = await submitOvertimeRequest({ companyId, actor: { userId: employeeUserId, email: "s@two.test" }, employee: { id: employeeId, branchId }, ymd: "2026-10-13", reason: "Short" });
    expect(small).toEqual({ ok: false, error: "OVERTIME_BELOW_MINIMUM" });
    const none = await submitOvertimeRequest({ companyId, actor: { userId: employeeUserId, email: "s@two.test" }, employee: { id: employeeId, branchId }, ymd: "2026-10-20", reason: "No shift" });
    expect(none).toEqual({ ok: false, error: "OVERTIME_NO_DAY" });
  });

  it("the employee who asked cannot decide it; the manager can", async () => {
    const request = await db.approvalRequest.findFirstOrThrow({ where: { companyId, date: dayKeyFromYmd("2026-10-12") } });
    const own = await decideOvertimeRequest({ companyId, actor: { userId: employeeUserId, role: "EMPLOYEE", email: "s@two.test" }, requestId: request.id, decision: "APPROVED" });
    expect(own).toEqual({ ok: false, error: "OWN_REQUEST" });
    const result = await decideOvertimeRequest({ companyId, actor: manager(), requestId: request.id, decision: "APPROVED" });
    expect(result).toMatchObject({ ok: true, outcome: "SENT_TO_HR" });
  });
});

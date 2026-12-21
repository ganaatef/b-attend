/**
 * Overtime requests end to end on synthetic data (local database only):
 * automatic request after clock-out, minimum, duplicate punches/recalc,
 * waiting for a punch under review, a shift past midnight, decisions within
 * scope (department / other department / other company / own request),
 * rejection reason, notifications, and the payroll summary.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { decideOvertimeRequest } from "@/lib/attendance/overtime-decisions";
import { overtimeDecisionBlock } from "@/lib/attendance/overtime-requests";
import { summarizeAttendanceForPayroll } from "@/lib/hr/payroll";
import { dayKeyFromYmd, shiftInstants } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const TZ = "Africa/Cairo";
const HASH = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const REQUESTS_FROM = new Date("2026-11-10T00:00:00Z");

let companyId: string;
let otherCompanyId: string;
let deptA: string;
let deptB: string;
let branchId: string;
let policyId: string;
let nightPolicyId: string;
let employeeId: string;
let employeeUserId: string;
let managerAUserId: string;
let managerBUserId: string;
let otherHrUserId: string;
let branchManagerUserId: string;
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

async function shift(ymd: string, start: string, end: string, clockOut: string, opts: { policy?: string; outStatus?: "ACCEPTED" | "NEEDS_APPROVAL"; outNextDay?: boolean } = {}) {
  const { expectedStart, expectedEnd } = shiftInstants(ymd, start, end, TZ);
  const schedule = await db.schedule.create({
    data: { companyId, employeeId, branchId, date: dayKeyFromYmd(ymd), shiftPolicyId: opts.policy ?? policyId, expectedStart, expectedEnd },
  });
  const outLocal = shiftInstants(opts.outNextDay ? expectedEnd.toISOString().slice(0, 10) : ymd, clockOut, clockOut, TZ).expectedStart;
  await db.punch.create({ data: { companyId, employeeId, branchId, scheduleId: schedule.id, type: "CLOCK_IN", timestamp: expectedStart, status: "ACCEPTED" } });
  const out = await db.punch.create({
    data: { companyId, employeeId, branchId, scheduleId: schedule.id, type: "CLOCK_OUT", timestamp: outLocal, status: opts.outStatus ?? "ACCEPTED" },
  });
  await recalculateAttendanceDay({ employeeId, date: dayKeyFromYmd(ymd), timeZone: TZ });
  return { schedule, out };
}

const requestFor = (ymd: string) =>
  db.approvalRequest.findMany({ where: { companyId, employeeId, type: "OVERTIME", date: dayKeyFromYmd(ymd) } });

beforeAll(async () => {
  const mk = (name: string) =>
    db.tenant.create({ data: { name, slug: `ot-${name}-${suffix}`, ownerEmail: `owner-${name}-${suffix}@ot.test`, ownerName: "Owner", ownerPhone: "+201000000000", status: "ACTIVE" } });
  const [company, other] = await Promise.all([mk("a"), mk("b")]);
  companyId = company.id;
  otherCompanyId = other.id;

  await db.companySettings.create({
    data: {
      companyId,
      timezone: TZ,
      overtimeEnabled: true,
      requireApprovalOvertime: true,
      overtimeMinMinutes: 30,
      overtimeRequestMode: "AUTO",
      overtimeApproverLevel: "DEPARTMENT",
      overtimeRequestsFrom: REQUESTS_FROM,
    },
  });

  const [a, b, branch] = await Promise.all([
    db.department.create({ data: { companyId, name: "Kitchen" } }),
    db.department.create({ data: { companyId, name: "Service" } }),
    db.branch.create({ data: { companyId, name: "Main", code: `M-${suffix}`, status: "ACTIVE" } }),
  ]);
  deptA = a.id;
  deptB = b.id;
  branchId = branch.id;

  const [p, night] = await Promise.all([
    db.shiftPolicy.create({ data: { companyId, name: "Evening", startTime: "18:00", endTime: "22:00", overtimeStartsAfterMinutes: 240 } }),
    db.shiftPolicy.create({ data: { companyId, name: "Night", startTime: "22:00", endTime: "06:00", overtimeStartsAfterMinutes: 480 } }),
  ]);
  policyId = p.id;
  nightPolicyId = night.id;

  const employee = await db.employee.create({ data: { companyId, employeeCode: `OT-${suffix}`, fullName: "Overtime Tester", departmentId: deptA, branchId, status: "ACTIVE" } });
  employeeId = employee.id;
  const user = (role: string, name: string, cid = companyId, extra: object = {}) =>
    db.user.create({ data: { companyId: cid, name, email: `${name}-${suffix}@ot.test`, passwordHash: HASH, role: role as never, ...extra } });
  employeeUserId = (await user("EMPLOYEE", "staff", companyId, { employeeId })).id;
  managerAUserId = (await user("EMPLOYEE", "kitchen-manager")).id;
  managerBUserId = (await user("EMPLOYEE", "service-manager")).id;
  otherHrUserId = (await user("HR_ADMIN", "other-hr", otherCompanyId)).id;
  branchManagerUserId = (await user("BRANCH_MANAGER", "branch-manager")).id;
  await db.branch.update({ where: { id: branchId }, data: { managerId: branchManagerUserId } });

  const role = await db.tenantRole.create({
    data: {
      companyId,
      code: `DEPT_APPROVER_${suffix.replaceAll("-", "_").toUpperCase()}`,
      name: "Department approver",
      isSystem: false,
      permissions: { create: { companyId, permissionKey: "attendance.approve" } },
    },
  });
  await db.userRoleAssignment.createMany({
    data: [
      { companyId, userId: managerAUserId, roleId: role.id, scopeType: "DEPARTMENT", scopeId: deptA, scopeKey: deptA },
      { companyId, userId: managerBUserId, roleId: role.id, scopeType: "DEPARTMENT", scopeId: deptB, scopeKey: deptB },
    ],
  });
});

afterAll(async () => {
  for (const id of [companyId, otherCompanyId]) {
    if (!id) continue;
    await db.notification.deleteMany({ where: { companyId: id } });
    await db.auditLog.deleteMany({ where: { companyId: id } });
    await db.approvalRequest.deleteMany({ where: { companyId: id } });
    await db.attendanceDay.deleteMany({ where: { companyId: id } });
    await db.punch.deleteMany({ where: { companyId: id } });
    await db.schedule.deleteMany({ where: { companyId: id } });
    await db.userRoleAssignment.deleteMany({ where: { companyId: id } });
    await db.tenantRolePermission.deleteMany({ where: { companyId: id } });
    await db.tenantRole.deleteMany({ where: { companyId: id } });
    await db.user.deleteMany({ where: { companyId: id } });
    await db.employee.deleteMany({ where: { companyId: id } });
    await db.shiftPolicy.deleteMany({ where: { companyId: id } });
    await db.branch.deleteMany({ where: { companyId: id } });
    await db.department.deleteMany({ where: { companyId: id } });
    await db.companySettings.deleteMany({ where: { companyId: id } });
    await db.tenant.delete({ where: { id } });
  }
  await db.$disconnect();
});

describe("automatic overtime request", () => {
  it("does not open a request below the minimum (20 min)", async () => {
    await shift("2026-11-12", "18:00", "22:00", "22:20");
    expect(await requestFor("2026-11-12")).toHaveLength(0);
  });

  it("opens one pending request for 40 minutes, with shift end, clock-out and minutes", async () => {
    await shift("2026-11-13", "18:00", "22:00", "22:40");
    const [request] = await requestFor("2026-11-13");
    expect(request.status).toBe("PENDING");
    expect(request.proposedMinutes).toBe(40);
    expect(request.requestedById).toBeNull();
    expect(request.relatedPunchId).toBeNull();
    const data = JSON.parse(request.requestedData!);
    expect(data.source).toBe("AUTO");
    expect(new Date(data.shiftEnd).toISOString()).toBe(shiftInstants("2026-11-13", "18:00", "22:00", TZ).expectedEnd.toISOString());
    expect(new Date(data.clockOut).toISOString()).toBe(shiftInstants("2026-11-13", "22:40", "22:40", TZ).expectedStart.toISOString());
  });

  it("notifies the department manager only (not another department's manager, not the employee)", async () => {
    const [request] = await requestFor("2026-11-13");
    const notes = await db.notification.findMany({ where: { companyId, link: `/approvals/${request.id}` } });
    const users = notes.map((n) => n.userId);
    expect(users).toContain(managerAUserId);
    expect(users).not.toContain(managerBUserId);
    expect(users).not.toContain(employeeUserId);
  });

  it("does not duplicate on a repeated clock-out or recalculation", async () => {
    const { schedule } = await (async () => ({ schedule: await db.schedule.findFirstOrThrow({ where: { companyId, employeeId, date: dayKeyFromYmd("2026-11-13") } }) }))();
    await db.punch.create({
      data: { companyId, employeeId, branchId, scheduleId: schedule.id, type: "CLOCK_OUT", timestamp: shiftInstants("2026-11-13", "22:41", "22:41", TZ).expectedStart, status: "ACCEPTED" },
    });
    await recalculateAttendanceDay({ employeeId, date: dayKeyFromYmd("2026-11-13"), timeZone: TZ });
    await recalculateAttendanceDay({ employeeId, date: dayKeyFromYmd("2026-11-13"), timeZone: TZ });
    const requests = await requestFor("2026-11-13");
    expect(requests).toHaveLength(1);
    expect(requests[0].proposedMinutes).toBe(41);
  });

  it("waits for a clock-out under review, then opens after the punch is accepted", async () => {
    const { out } = await shift("2026-11-14", "18:00", "22:00", "22:50", { outStatus: "NEEDS_APPROVAL" });
    expect(await requestFor("2026-11-14")).toHaveLength(0);
    await db.punch.update({ where: { id: out.id }, data: { status: "ACCEPTED" } });
    await recalculateAttendanceDay({ employeeId, date: dayKeyFromYmd("2026-11-14"), timeZone: TZ });
    const [request] = await requestFor("2026-11-14");
    expect(request.proposedMinutes).toBe(50);
  });

  it("handles a shift that crosses midnight (22:00–06:00, out 06:45) on the shift's start date", async () => {
    await shift("2026-11-15", "22:00", "06:00", "06:45", { policy: nightPolicyId, outNextDay: true });
    const [request] = await requestFor("2026-11-15");
    expect(request.proposedMinutes).toBe(45);
    expect(await requestFor("2026-11-16")).toHaveLength(0);
  });

  it("is not retroactive: a shift before requests were turned on gets no request", async () => {
    await shift("2026-11-05", "18:00", "22:00", "22:50");
    expect(await requestFor("2026-11-05")).toHaveLength(0);
  });
});

describe("deciding", () => {
  it("blocks another department's manager, another company and the employee", async () => {
    const [request] = await requestFor("2026-11-13");
    const decide = (userId: string, role: string, cid = companyId) =>
      decideOvertimeRequest({ companyId: cid, actor: { userId, role, email: "x@ot.test" }, requestId: request.id, decision: "APPROVED" });
    expect(await decide(managerBUserId, "EMPLOYEE")).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    expect(await decide(otherHrUserId, "HR_ADMIN", otherCompanyId)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await decide(employeeUserId, "EMPLOYEE")).toEqual({ ok: false, error: "OWN_REQUEST" });
    // Department level: the branch manager is out of scope.
    expect(await decide(branchManagerUserId, "BRANCH_MANAGER")).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
  });

  it("requires a reason to reject", async () => {
    const [request] = await requestFor("2026-11-14");
    const result = await decideOvertimeRequest({ companyId, actor: { userId: managerAUserId, role: "EMPLOYEE", email: "m@ot.test" }, requestId: request.id, decision: "REJECTED", notes: " " });
    expect(result).toEqual({ ok: false, error: "REASON_REQUIRED" });
  });

  it("approves without touching punches or worked hours, records who and when, and only once", async () => {
    const dayKey = dayKeyFromYmd("2026-11-13");
    const [request] = await requestFor("2026-11-13");
    const before = await db.attendanceDay.findUniqueOrThrow({ where: { companyId_employeeId_date: { companyId, employeeId, date: dayKey } } });
    const punchesBefore = await db.punch.findMany({ where: { companyId, employeeId }, select: { id: true, status: true, timestamp: true }, orderBy: { id: "asc" } });

    const result = await decideOvertimeRequest({ companyId, actor: { userId: managerAUserId, role: "EMPLOYEE", email: "m@ot.test" }, requestId: request.id, decision: "APPROVED" });
    expect(result).toMatchObject({ ok: true });

    const after = await db.approvalRequest.findUniqueOrThrow({ where: { id: request.id } });
    expect(after.status).toBe("APPROVED");
    expect(after.approvedById).toBe(managerAUserId);
    expect(after.approvedAt).toBeInstanceOf(Date);
    expect(after.approvedMinutes).toBe(41);
    const dayAfter = await db.attendanceDay.findUniqueOrThrow({ where: { companyId_employeeId_date: { companyId, employeeId, date: dayKey } } });
    expect(dayAfter.workedMinutes).toBe(before.workedMinutes);
    expect(dayAfter.overtimeMinutes).toBe(before.overtimeMinutes);
    expect(await db.punch.findMany({ where: { companyId, employeeId }, select: { id: true, status: true, timestamp: true }, orderBy: { id: "asc" } })).toEqual(punchesBefore);

    const again = await decideOvertimeRequest({ companyId, actor: { userId: managerAUserId, role: "EMPLOYEE", email: "m@ot.test" }, requestId: request.id, decision: "REJECTED", notes: "late change" });
    expect(again).toEqual({ ok: false, error: "NOT_PENDING" });

    const audit = await db.auditLog.findFirst({ where: { companyId, entityId: request.id, action: "APPROVAL_APPROVED" } });
    expect(audit?.actorId).toBe(managerAUserId);
    const employeeNote = await db.notification.findFirst({ where: { companyId, userId: employeeUserId, eventType: "OVERTIME_APPROVED" } });
    expect(employeeNote).not.toBeNull();
  });

  it("rejects with a reason the employee can see", async () => {
    const [request] = await requestFor("2026-11-14");
    const result = await decideOvertimeRequest({ companyId, actor: { userId: managerAUserId, role: "EMPLOYEE", email: "m@ot.test" }, requestId: request.id, decision: "REJECTED", notes: "Not authorised in advance" });
    expect(result).toMatchObject({ ok: true });
    const after = await db.approvalRequest.findUniqueOrThrow({ where: { id: request.id } });
    expect(after.status).toBe("REJECTED");
    expect(after.rejectedById).toBe(managerAUserId);
    expect(after.managerNotes).toBe("Not authorised in advance");
    const note = await db.notification.findFirst({ where: { companyId, userId: employeeUserId, eventType: "OVERTIME_REJECTED" } });
    expect(JSON.parse(note!.body).notes).toBe("Not authorised in advance");
  });

  it("branch level: the legacy branch manager of the employee's branch may decide", async () => {
    await db.companySettings.update({ where: { companyId }, data: { overtimeApproverLevel: "BRANCH" } });
    const [request] = await requestFor("2026-11-15");
    const outOfScope = await decideOvertimeRequest({ companyId, actor: { userId: managerAUserId, role: "EMPLOYEE", email: "m@ot.test" }, requestId: request.id, decision: "APPROVED" });
    expect(outOfScope).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    const employee = await db.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { id: true, userId: true, branchId: true, departmentId: true } });
    const block = await overtimeDecisionBlock({
      companyId,
      actorUserId: branchManagerUserId,
      actorRole: "BRANCH_MANAGER",
      level: "BRANCH",
      employee,
      requestedById: request.requestedById,
      requestBranchId: request.branchId,
    });
    expect(block).toBeNull();
    await db.companySettings.update({ where: { companyId }, data: { overtimeApproverLevel: "DEPARTMENT" } });
  });
});

describe("payroll draft", () => {
  it("pays approved minutes only for shifts under requests, shows pending, keeps earlier shifts", async () => {
    // Nov: 05 (before start, 50 min, kept), 12 (20 min, under minimum),
    // 13 (approved 41), 14 (rejected 50), 15 (pending 45).
    const summary = await summarizeAttendanceForPayroll(employeeId, companyId, 2026, 11);
    const byDay = Object.fromEntries((summary.overtimeDays ?? []).map((d) => [d.date.toISOString().slice(0, 10), d.overtimeMinutes]));
    expect(byDay["2026-11-05"]).toBe(50);
    expect(byDay["2026-11-13"]).toBe(41);
    expect(byDay["2026-11-14"]).toBeUndefined();
    expect(byDay["2026-11-15"]).toBeUndefined();
    expect(summary.overtimePendingDays).toBe(1);
    expect(summary.overtimePendingMinutes).toBe(45);
    expect(summary.overtimeUnapprovedMinutes).toBe(50 + 20);
  });

  it("a company without requests keeps paying recorded overtime", async () => {
    await db.companySettings.update({ where: { companyId }, data: { overtimeRequestMode: "OFF", overtimeRequestsFrom: null } });
    const summary = await summarizeAttendanceForPayroll(employeeId, companyId, 2026, 11);
    const total = (summary.overtimeDays ?? []).reduce((sum, d) => sum + d.overtimeMinutes, 0);
    expect(total).toBe(50 + 20 + 41 + 50 + 45);
    expect(summary.overtimePendingDays).toBe(0);
    await db.companySettings.update({ where: { companyId }, data: { overtimeRequestMode: "AUTO", overtimeRequestsFrom: REQUESTS_FROM } });
  });
});

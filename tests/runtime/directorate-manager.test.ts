/** A directorate manager (a plain employee): requests, week planning, team today, penalties. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { managerDecide, managerHistory, managerInbox, managerScopes, type ManagerActor } from "@/lib/mobile/manager";
import { teamToday } from "@/lib/mobile/team-today";
import { copyPreviousWeek, setTeamShift, teamWeek } from "@/lib/schedules/team-week";
import { createLeaveRequest } from "@/lib/hr/leave-requests";
import { createMissionRequest } from "@/lib/attendance/missions";
import { createPenaltyCase, decidePenaltyCase, deductPenaltyInRun, submitPenaltyStatement } from "@/lib/hr/penalty-cases";
import { documentChoices, resolveDocumentChoice } from "@/lib/hr/employee-documents";
import { evaluatePermission } from "@/lib/auth/authorization";
import { addDaysYmd, dayKeyFromYmd, tenantYmd, weekdayOfYmd } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const u = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const id: Record<string, string> = {};
const actor: Record<string, ManagerActor> = {};
const today = tenantYmd(new Date(), "Africa/Cairo");

async function person(key: string, role: string, extra: { divisionId?: string; login?: boolean } = {}) {
  const e = await db.employee.create({ data: { companyId: id.t, employeeCode: `${key}-${u}`, fullName: key, branchId: id.branch, divisionId: extra.divisionId ?? null, status: "ACTIVE" } });
  id[`${key}E`] = e.id;
  if (extra.login !== false) {
    const user = await db.user.create({ data: { companyId: id.t, employeeId: e.id, name: key, email: `${key}-${u}@t.test`, passwordHash: "x", role: role as never, status: "ACTIVE" } });
    await db.employee.update({ where: { id: e.id }, data: { userId: user.id } });
    id[key] = user.id;
    actor[key] = { companyId: id.t, userId: user.id, role, email: user.email, employeeId: e.id };
  }
}

beforeAll(async () => {
  id.t = (await db.tenant.create({ data: { name: "dm", slug: `dm-${u}`, ownerEmail: `o-${u}@t.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.companySettings.create({ data: { companyId: id.t, timezone: "Africa/Cairo", overtimeApprovalSteps: 2 } });
  id.branch = (await db.branch.create({ data: { companyId: id.t, name: "B", code: `B-${u}`, status: "ACTIVE" } })).id;
  id.div = (await db.division.create({ data: { companyId: id.t, name: "Production" } })).id;
  await person("hr", "HR_ADMIN");
  await person("mgr", "EMPLOYEE", { divisionId: id.div });
  await person("worker", "EMPLOYEE", { divisionId: id.div });
  await person("nologin", "EMPLOYEE", { divisionId: id.div, login: false });
  await person("outsider", "EMPLOYEE");
  await db.division.update({ where: { id: id.div }, data: { managerUserId: id.mgr } });
  id.policy = (await db.shiftPolicy.create({ data: { companyId: id.t, name: "Day", startTime: "09:00", endTime: "17:00", status: "ACTIVE" } })).id;
  await db.payrollProfile.create({ data: { companyId: id.t, employeeId: id.workerE, salaryType: "MONTHLY", baseSalary: 9000, active: true } });
});
afterAll(async () => {
  const w = { where: { companyId: id.t } };
  for (const m of ["notification", "auditLog", "penaltyCase", "penaltyPolicyItem", "companyDocumentType", "employeeWarning", "payrollAdjustment", "payrollRunLine", "payrollRun", "payrollProfile", "approvalRequest", "leaveRequest", "leaveBalance", "leaveType", "missionRequest", "attendanceDay", "schedule", "shiftPolicy", "division", "user", "employee", "branch", "companySettings"] as const) {
    await (db[m] as unknown as { deleteMany: (a: typeof w) => Promise<unknown> }).deleteMany(w);
  }
  await db.tenant.delete({ where: { id: id.t } });
  await db.$disconnect();
});

describe("requests", () => {
  it("leave: the directorate manager is told, sees it, approves it; the employee is told", async () => {
    const type = async () => (await db.leaveType.findFirstOrThrow({ where: { companyId: id.t, requiresDocument: false, requiresApproval: true } })).id;
    await import("@/lib/hr/leave-balances").then((m) => m.ensureDefaultLeaveTypes(id.t));
    // Keep this unrelated leave outside both weeks used by the roster tests.
    // +10 lands in the copy target some weekdays (e.g. Friday → next Monday).
    const start = addDaysYmd(today, 28);
    const lt = await type();
    await db.leaveType.update({ where: { id: lt }, data: { } });
    const { ensureLeaveBalances } = await import("@/lib/hr/leave-balances");
    await ensureLeaveBalances(id.t, id.workerE, Number(start.slice(0, 4)));
    const made = await createLeaveRequest({ companyId: id.t, employeeId: id.workerE, leaveTypeId: lt, startYmd: start, endYmd: start, requestedById: id.worker });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(await db.notification.findMany({ where: { companyId: id.t, eventType: "LEAVE_REQUESTED" }, select: { userId: true } })).toEqual([{ userId: id.mgr }]);
    expect((await managerInbox(actor.outsider, await managerScopes(actor.outsider)))).toEqual([]);
    expect((await managerInbox(actor.mgr, await managerScopes(actor.mgr))).map((x) => x.id)).toContain(made.request.id);
    expect(await managerDecide(actor.outsider, { kind: "LEAVE", id: made.request.id, approve: true })).toMatchObject({ ok: false });
    expect(await managerDecide(actor.mgr, { kind: "LEAVE", id: made.request.id, approve: true })).toEqual({ ok: true });
    expect(await db.notification.count({ where: { userId: id.worker, eventType: "LEAVE_APPROVED" } })).toBe(1);
  });

  it("mission: appears in the inbox, decided once, shown in history", async () => {
    const made = await createMissionRequest({ companyId: id.t, employeeId: id.workerE, startYmd: addDaysYmd(today, 2), reason: "Supplier visit", requestedById: id.worker, todayYmd: today });
    if (!made.ok) throw new Error(made.code);
    expect((await managerInbox(actor.mgr, await managerScopes(actor.mgr))).find((x) => x.id === made.mission.id)).toMatchObject({ kind: "MISSION" });
    expect(await managerDecide(actor.mgr, { kind: "MISSION", id: made.mission.id, approve: false, notes: "Not needed" })).toEqual({ ok: true });
    expect(await managerDecide(actor.mgr, { kind: "MISSION", id: made.mission.id, approve: true })).toEqual({ ok: false, error: "NOT_PENDING" });
    expect((await managerHistory(actor.mgr, await managerScopes(actor.mgr))).find((x) => x.id === made.mission.id)).toMatchObject({ status: "REJECTED", notes: "Not needed", decidedBy: "mgr" });
    expect(await managerHistory(actor.outsider, await managerScopes(actor.outsider))).toEqual([]);
  });

  it("overtime: the directorate manager approves first, HR decides last", async () => {
    const ot = await db.approvalRequest.create({ data: { companyId: id.t, employeeId: id.workerE, branchId: id.branch, type: "OVERTIME", reason: "auto", status: "PENDING", date: dayKeyFromYmd(addDaysYmd(today, -1)), proposedMinutes: 90 } });
    expect(await managerDecide(actor.mgr, { kind: "OVERTIME", id: ot.id, approve: true })).toEqual({ ok: true });
    expect(await db.approvalRequest.findUniqueOrThrow({ where: { id: ot.id } })).toMatchObject({ status: "PENDING", approvalStep: 2, firstApprovedById: id.mgr });
    expect((await managerInbox(actor.mgr, await managerScopes(actor.mgr))).map((x) => x.id)).not.toContain(ot.id);
    expect(await managerDecide(actor.hr, { kind: "OVERTIME", id: ot.id, approve: true })).toEqual({ ok: true });
    expect((await db.approvalRequest.findUniqueOrThrow({ where: { id: ot.id } })).status).toBe("APPROVED");
  });

  it("never for themselves, and no payroll or advances", async () => {
    const who = { companyId: id.t, userId: id.mgr, legacyRole: "EMPLOYEE" };
    for (const permission of ["leave.approve", "attendance.approve", "schedules.manage"] as const) {
      expect((await evaluatePermission({ ...who, permission, scope: { divisionId: id.div, targetUserId: id.mgr } })).allowed).toBe(false);
      expect((await evaluatePermission({ ...who, permission, scope: { divisionId: id.div, targetUserId: null } })).allowed).toBe(true);
    }
    expect((await evaluatePermission({ ...who, permission: "payroll.manage", scope: { divisionId: id.div } })).allowed).toBe(false);
    expect((await evaluatePermission({ ...who, permission: "employees.sensitive.view", scope: { divisionId: id.div } })).allowed).toBe(false);
  });
});

describe("the week", () => {
  const start = addDaysYmd(today, 7 - weekdayOfYmd(today));
  it("sets, replaces and clears a shift inside the directorate only", async () => {
    expect(await setTeamShift(actor.mgr, { employeeId: id.workerE, ymd: start, policyId: id.policy })).toEqual({ ok: true });
    expect(await setTeamShift(actor.mgr, { employeeId: id.nologinE, ymd: start, policyId: id.policy })).toEqual({ ok: true });
    expect(await setTeamShift(actor.mgr, { employeeId: id.workerE, ymd: start, policyId: id.policy })).toEqual({ ok: true });
    expect(await db.schedule.count({ where: { employeeId: id.workerE } })).toBe(1);
    expect(await setTeamShift(actor.mgr, { employeeId: id.outsiderE, ymd: start, policyId: id.policy })).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    expect(await setTeamShift(actor.mgr, { employeeId: id.mgrE, ymd: start, policyId: id.policy })).toEqual({ ok: false, error: "OWN_SCHEDULE" });
    expect(await setTeamShift(actor.mgr, { employeeId: id.workerE, ymd: addDaysYmd(today, -1), policyId: id.policy })).toEqual({ ok: false, error: "PAST_DAY" });
    expect(await teamWeek(actor.outsider, start)).toBeNull();
    const week = (await teamWeek(actor.mgr, start))!;
    expect(week.employees.map((e) => e.nameEn).sort()).toEqual(["mgr", "nologin", "worker"]);
    expect(week.employees.find((e) => e.id === id.workerE)!.days[0]).toMatchObject({ kind: "SHIFT", name: "Day" });
  });
  it("copies last week without touching days already planned", async () => {
    const next = addDaysYmd(start, 7);
    expect(await setTeamShift(actor.mgr, { employeeId: id.workerE, ymd: addDaysYmd(start, 1), policyId: id.policy })).toEqual({ ok: true });
    expect(await setTeamShift(actor.mgr, { employeeId: id.workerE, ymd: next, policyId: id.policy })).toEqual({ ok: true });
    expect(await copyPreviousWeek(actor.mgr, next)).toEqual({ created: 2, skipped: 1 });
    expect(await copyPreviousWeek(actor.mgr, next)).toEqual({ created: 0, skipped: 3 });
    expect(await setTeamShift(actor.mgr, { employeeId: id.workerE, ymd: next, policyId: null })).toEqual({ ok: true });
  });
  it("approved leave with no schedule blocks direct planning and copy", async () => {
    const sourceDay = addDaysYmd(start, 42);
    const targetDay = addDaysYmd(sourceDay, 7);
    expect(await setTeamShift(actor.mgr, { employeeId: id.workerE, ymd: sourceDay, policyId: id.policy })).toEqual({ ok: true });
    const annual = await db.leaveType.findUniqueOrThrow({ where: { companyId_code: { companyId: id.t, code: "ANNUAL" } } });
    const leave = await createLeaveRequest({ companyId: id.t, employeeId: id.workerE, leaveTypeId: annual.id, startYmd: targetDay, endYmd: targetDay, requestedById: id.worker });
    if (!leave.ok) throw new Error(leave.code);
    expect(await managerDecide(actor.mgr, { kind: "LEAVE", id: leave.request.id, approve: true })).toEqual({ ok: true });
    const key = { companyId_employeeId_date: { companyId: id.t, employeeId: id.workerE, date: dayKeyFromYmd(targetDay) } };
    expect(await db.schedule.findUnique({ where: key })).toBeNull();
    expect(await setTeamShift(actor.mgr, { employeeId: id.workerE, ymd: targetDay, policyId: id.policy })).toEqual({ ok: false, error: "ON_LEAVE" });
    expect(await copyPreviousWeek(actor.mgr, targetDay)).toEqual({ created: 0, skipped: 1 });
    expect(await db.schedule.findUnique({ where: key })).toBeNull();
  });
});

describe("team today", () => {
  it("tells no-shows from days off and flags repeated absence", async () => {
    const now = new Date();
    await db.schedule.create({ data: { companyId: id.t, employeeId: id.workerE, branchId: id.branch, date: dayKeyFromYmd(today), expectedStart: new Date(now.getTime() - 3_600_000), expectedEnd: new Date(now.getTime() + 3_600_000), status: "SCHEDULED" } });
    for (const back of [1, 2, 3]) await db.attendanceDay.create({ data: { companyId: id.t, employeeId: id.workerE, date: dayKeyFromYmd(addDaysYmd(today, -back)), status: "ABSENT" } });
    await db.attendanceDay.create({ data: { companyId: id.t, employeeId: id.nologinE, date: dayKeyFromYmd(today), status: "LATE", lateMinutes: 20, actualClockIn: now } });
    const t = (await teamToday(actor.mgr, now))!;
    expect(t.counts).toMatchObject({ total: 2, present: 1, late: 1, noShow: 1 });
    expect(t.people[0]).toMatchObject({ id: id.workerE, state: "NO_SHOW", absentRun: 3 });
    expect(t.alerts).toEqual([expect.objectContaining({ id: id.workerE, days: 3 })]);
    expect(await teamToday(actor.outsider, now)).toBeNull();
  });
});

describe("penalties", () => {
  it("policy sets the penalty, the employee answers, HR decides, payroll only on request", async () => {
    id.item = (await db.penaltyPolicyItem.create({ data: { companyId: id.t, category: "x", title: "Left the site", steps: [0.5, 3] } })).id;
    const c = { employeeId: id.workerE, policyItemId: id.item, ymd: today };
    expect(await createPenaltyCase(actor.outsider, c)).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    expect(await createPenaltyCase(actor.mgr, { ...c, employeeId: id.mgrE })).toEqual({ ok: false, error: "OWN_REQUEST" });
    expect(await createPenaltyCase(actor.mgr, { ...c, ymd: addDaysYmd(today, -40) })).toEqual({ ok: false, error: "INVALID_DATE" });
    // Days sent by the client are ignored: the policy decides.
    const one = await createPenaltyCase(actor.mgr, { ...c, days: 5 });
    expect(one).toMatchObject({ ok: true, days: 0.5, occurrence: 1 });
    if (!one.ok) return;
    expect(await db.notification.count({ where: { userId: id.worker, eventType: "PENALTY_STATEMENT_ASKED" } })).toBe(1);
    expect(await decidePenaltyCase(actor.mgr, { caseId: one.id, approve: true })).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    expect(await decidePenaltyCase(actor.hr, { caseId: one.id, approve: true })).toEqual({ ok: false, error: "STATEMENT_REQUIRED" });
    expect(await submitPenaltyStatement({ companyId: id.t, employeeId: id.outsiderE, caseId: one.id, statement: "not mine", userId: id.outsider, email: "x" })).toEqual({ ok: false, error: "NOT_PENDING" });
    expect(await submitPenaltyStatement({ companyId: id.t, employeeId: id.workerE, caseId: one.id, statement: "I had permission", userId: id.worker, email: "x" })).toEqual({ ok: true });
    expect(await decidePenaltyCase(actor.hr, { caseId: one.id, approve: true })).toEqual({ ok: true });
    expect(await db.employeeWarning.count({ where: { employeeId: id.workerE } })).toBe(1);
    expect(await db.payrollAdjustment.count({ where: { companyId: id.t } })).toBe(0);

    // Second time within the year: the harsher step. A third would pass five days this month.
    const two = await createPenaltyCase(actor.mgr, c);
    expect(two).toMatchObject({ days: 3, occurrence: 2 });
    if (!two.ok) return;
    expect(await decidePenaltyCase(actor.hr, { caseId: two.id, approve: true, statement: "Heard in person" })).toEqual({ ok: true });
    const three = await createPenaltyCase(actor.mgr, c);
    if (!three.ok) return;
    expect(await decidePenaltyCase(actor.hr, { caseId: three.id, approve: true, statement: "Heard" })).toEqual({ ok: false, error: "MONTH_CAP" });

    const now = new Date();
    const run = await db.payrollRun.create({ data: { companyId: id.t, year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, status: "DRAFT" } as never });
    expect(await deductPenaltyInRun(actor.mgr, two.id, run.id)).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    expect(await deductPenaltyInRun(actor.hr, two.id, run.id)).toEqual({ ok: true, amount: 900 });
    expect(await deductPenaltyInRun(actor.hr, two.id, run.id)).toEqual({ ok: false, error: "ALREADY_LINKED" });
    expect(await db.payrollAdjustment.findMany({ where: { companyId: id.t }, select: { amount: true, status: true, type: true } })).toEqual([{ amount: 900, status: "APPROVED", type: "PENALTY" }]);
    await db.payrollRun.update({ where: { id: run.id }, data: { status: "LOCKED" } });
    expect(await deductPenaltyInRun(actor.hr, one.id, run.id)).toEqual({ ok: false, error: "RUN_NOT_OPEN" });
  });
});

describe("hiring documents", () => {
  it("offers the company's own documents, and only its own", async () => {
    await db.companyDocumentType.create({ data: { companyId: id.t, name: "رخصة قيادة" } });
    expect((await documentChoices(id.t)).map((x) => x.value)).toEqual(expect.arrayContaining(["MILITARY_STATUS", "CRIMINAL_RECORD", "custom:رخصة قيادة"]));
    expect(await resolveDocumentChoice(id.t, "custom:رخصة قيادة")).toEqual({ documentType: "OTHER", customName: "رخصة قيادة" });
    expect(await resolveDocumentChoice("other-tenant", "custom:رخصة قيادة")).toBeNull();
    expect(await resolveDocumentChoice(id.t, "NOPE")).toBeNull();
  });
});

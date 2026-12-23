/** Operations -> area manager -> branch manager -> staff: what each sees, decides and is told. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { managerDecide, managerInbox, managerScopes, type ManagerActor } from "@/lib/mobile/manager";
import { teamToday } from "@/lib/mobile/team-today";
import { createMissionRequest } from "@/lib/attendance/missions";
import { approverUserIds } from "@/lib/notifications/request-events";
import { overtimeApproverUserIds } from "@/lib/attendance/overtime-requests";
import { evaluatePermission, getPermissionAccessScopes } from "@/lib/auth/authorization";
import { setDirectManager } from "@/lib/org/reporting";
import { applyStructure } from "@/lib/org/structures";
import { loadTaskScopes, relationTo } from "@/lib/tasks/access";
import { addDaysYmd, tenantYmd } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const u = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const id: Record<string, string> = {};
const actor: Record<string, ManagerActor> = {};
const today = tenantYmd(new Date(), "Africa/Cairo");

async function person(key: string, role: string, branch: string | null, login = true) {
  const e = await db.employee.create({ data: { companyId: id.t, employeeCode: `${key}-${u}`, fullName: key, branchId: branch ? id[branch] : null, status: "ACTIVE" } });
  id[`${key}E`] = e.id;
  if (!login) return;
  const user = await db.user.create({ data: { companyId: id.t, employeeId: e.id, name: key, email: `${key}-${u}@t.test`, passwordHash: "x", role: role as never, status: "ACTIVE" } });
  await db.employee.update({ where: { id: e.id }, data: { userId: user.id } });
  id[key] = user.id;
  actor[key] = { companyId: id.t, userId: user.id, role, email: user.email, employeeId: e.id };
}
const names = async (key: string) => (await teamToday(actor[key]))?.people.map((p) => p.nameEn).sort() ?? null;
const who = (ids: string[]) => ids.map((x) => Object.keys(id).find((k) => id[k] === x)).sort();

beforeAll(async () => {
  id.t = (await db.tenant.create({ data: { name: "rl", slug: `rl-${u}`, ownerEmail: `o-${u}@t.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.companySettings.create({ data: { companyId: id.t, timezone: "Africa/Cairo" } });
  for (const b of ["b1", "b2", "b3"]) id[b] = (await db.branch.create({ data: { companyId: id.t, name: b, code: `${b}-${u}`, status: "ACTIVE" } })).id;
  await person("hr", "HR_ADMIN", null);
  await person("ops", "EMPLOYEE", null);
  await person("area", "EMPLOYEE", "b1");
  await person("bm1", "BRANCH_MANAGER", "b1");
  await person("bm2", "BRANCH_MANAGER", "b2");
  await person("bm3", "BRANCH_MANAGER", "b3");
  await person("cook1", "EMPLOYEE", "b1");
  await person("cook2", "EMPLOYEE", "b2", false);
  await person("cook3", "EMPLOYEE", "b3");
  for (const n of ["1", "2", "3"]) await db.branch.update({ where: { id: id[`b${n}`] }, data: { managerId: id[`bm${n}`] } });
  expect((await setDirectManager(id.t, [id.bm1E, id.bm2E], id.areaE)).ok).toBe(true);
  expect((await setDirectManager(id.t, [id.areaE, id.bm3E], id.opsE)).ok).toBe(true);
});
afterAll(async () => {
  const w = { where: { companyId: id.t } };
  for (const m of ["notification", "auditLog", "approvalRequest", "missionRequest", "jobTitle", "user", "employee", "department", "division", "branch", "companySettings"] as const) await (db[m] as unknown as { deleteMany: (a: typeof w) => Promise<unknown> }).deleteMany(w);
  await db.tenant.delete({ where: { id: id.t } });
  await db.$disconnect();
});

describe("the reporting line", () => {
  it("each level sees everyone below it, down to the staff", async () => {
    expect(await names("ops")).toEqual(["area", "bm1", "bm2", "bm3", "cook1", "cook2", "cook3"]);
    expect(await names("area")).toEqual(["bm1", "bm2", "cook1", "cook2"]);
    // The area manager is posted at b1, but is not in its branch manager's team.
    expect(await names("bm1")).toEqual(["cook1"]);
    expect(await names("cook1")).toBeNull();
  });

  it("the nearest manager is told; a manager's own request goes one up", async () => {
    expect(who(await approverUserIds(id.t, id.cook1E, "leave.approve"))).toEqual(["bm1"]);
    expect(who(await approverUserIds(id.t, id.bm1E, "leave.approve"))).toEqual(["area"]);
    expect(who(await approverUserIds(id.t, id.areaE, "leave.approve"))).toEqual(["ops"]);
    expect(who(await approverUserIds(id.t, id.opsE, "leave.approve"))).toEqual(["hr"]);
    // Pay stays with HR.
    expect(who(await approverUserIds(id.t, id.cook1E, "payroll.manage"))).toEqual(["hr"]);
    const cook = { id: id.cook1E, userId: id.cook1, branchId: id.b1, departmentId: null };
    expect(who(await overtimeApproverUserIds({ companyId: id.t, level: "BRANCH", employee: cook }))).toEqual(["bm1"]);
    expect(who(await overtimeApproverUserIds({ companyId: id.t, level: "HR", employee: cook }))).toEqual(["hr"]);
  });

  it("a branch manager who left is passed over", async () => {
    await db.user.update({ where: { id: id.bm2 }, data: { status: "SUSPENDED" } });
    expect(who(await approverUserIds(id.t, id.cook2E, "leave.approve"))).not.toContain("bm2");
    await db.user.update({ where: { id: id.bm2 }, data: { status: "ACTIVE" } });
    expect(who(await approverUserIds(id.t, id.cook2E, "leave.approve"))).toEqual(["bm2"]);
  });

  it("managers higher up see the request and may decide it; others may not", async () => {
    const made = await createMissionRequest({ companyId: id.t, employeeId: id.cook2E, startYmd: addDaysYmd(today, 1), reason: "bank", requestedById: null as never, todayYmd: today });
    expect(made.ok).toBe(true);
    const seen = async (key: string) => (await managerInbox(actor[key], await managerScopes(actor[key]))).length;
    expect([await seen("bm2"), await seen("area"), await seen("ops"), await seen("bm1"), await seen("bm3")]).toEqual([1, 1, 1, 0, 0]);
    const mission = await db.missionRequest.findFirstOrThrow({ where: { companyId: id.t } });
    expect((await managerDecide(actor.bm3, { kind: "MISSION", id: mission.id, approve: true })).ok).toBe(false);
    expect((await managerDecide(actor.ops, { kind: "MISSION", id: mission.id, approve: true })).ok).toBe(true);
  });

  it("nobody decides for their own manager, and the chain gives no pay or file rights", async () => {
    const may = async (key: string, target: string, permission: Parameters<typeof evaluatePermission>[0]["permission"]) => {
      const e = await db.employee.findUniqueOrThrow({ where: { id: id[`${target}E`] } });
      return (await evaluatePermission({ companyId: id.t, userId: id[key], legacyRole: actor[key].role, permission, scope: { branchId: e.branchId, departmentId: e.departmentId, targetUserId: e.userId, targetEmployeeId: e.id } })).allowed;
    };
    expect(await may("bm1", "area", "leave.approve")).toBe(false);
    expect(await may("area", "bm1", "leave.approve")).toBe(true);
    expect(await may("area", "area", "leave.approve")).toBe(false);
    for (const p of ["payroll.manage", "employees.sensitive.view", "employees.edit", "payroll.view"] as const) expect(await may("ops", "cook1", p), p).toBe(false);
    expect((await getPermissionAccessScopes({ companyId: id.t, userId: id.ops, legacyRole: "EMPLOYEE", permission: "payroll.manage" })).employeeIds).toBeUndefined();
  });

  it("tasks follow the same line", async () => {
    const task = { assigneeEmployeeId: id.cook1E, assigneeUserId: id.cook1, branchId: id.b1, departmentId: null, divisionId: null };
    expect(relationTo(await loadTaskScopes(actor.ops), actor.ops, task)).toMatchObject({ reviewer: true });
    expect(relationTo(await loadTaskScopes(actor.bm3), actor.bm3, task)).toEqual({ assignee: false, reviewer: false, viewer: false });
  });

  it("refuses loops and other companies' people", async () => {
    expect(await setDirectManager(id.t, [id.opsE], id.bm1E)).toEqual({ ok: false, error: "LOOP" });
    expect(await setDirectManager(id.t, [id.opsE], id.opsE)).toEqual({ ok: false, error: "LOOP" });
    const other = await db.employee.findFirst({ where: { companyId: { not: id.t } }, select: { id: true } });
    if (other) expect(await setDirectManager(id.t, [id.cook1E], other.id)).toEqual({ ok: false, error: "MANAGER_NOT_FOUND" });
  });

  it("clearing the manager takes the access away at once", async () => {
    await setDirectManager(id.t, [id.areaE], null);
    expect(await names("ops")).toEqual(["bm3", "cook3"]);
    await setDirectManager(id.t, [id.areaE], id.opsE);
  });
});

describe("ready-made structures", () => {
  it("adds what is missing once, and touches nothing that exists", async () => {
    const mine = await db.department.create({ data: { companyId: id.t, name: "المطبخ" } });
    const first = await applyStructure(id.t, "food", "ar");
    expect(first!.divisions).toBe(3);
    expect((await db.department.findUniqueOrThrow({ where: { id: mine.id } })).divisionId).toBeNull();
    expect(await applyStructure(id.t, "food", "ar")).toEqual({ divisions: 0, departments: 0, titles: 0 });
    expect(await applyStructure(id.t, "food", "en")).toEqual({ divisions: 0, departments: 0, titles: 0 });
    expect(await applyStructure(id.t, "nope", "ar")).toBeNull();
  });
});

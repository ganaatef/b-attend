/**
 * Runtime tests — tasks: creation within scope, status transitions, manager
 * review, notifications, history, reminders, file access, and isolation
 * between tenants, branches, departments and employees. Also checks that a
 * task never touches attendance or payroll.
 */
import { createRecurrence, createTemplate, deleteTemplate, generateRecurringTasks, listRecurrences, setRecurrenceActive } from "@/lib/tasks/recurrence";
import { employeeDirectoryWhere } from "@/lib/auth/employee-directory-scope";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { commentOnTask, createTask, createTasks, getTask, listMyTasks, listTeamTasks, sendDueTaskReminders, setChecklistItem, transitionTask } from "@/lib/tasks/service";
import { closePastChecklists, createChecklist, editChecklist, listChecklists, setChecklistActive } from "@/lib/tasks/checklists";
import { taskReport } from "@/lib/tasks/report";
import { createDivision, setDivisionMembers, updateDivision } from "@/lib/org/divisions";
import { evaluatePermission, getEffectivePermissions, getPermissionAccessScopes } from "@/lib/auth/authorization";
import { canViewAttachment } from "@/lib/files/attachment-access";
import { GET as mobileTask, POST as mobileTaskPost } from "@/app/api/mobile/tasks/[id]/route";
import { GET as managerTasks, POST as managerCreate } from "@/app/api/mobile/manager/tasks/route";
import { GET as managerTask, POST as managerDecide } from "@/app/api/mobile/manager/tasks/[id]/route";
import { GET as myTasksApi } from "@/app/api/mobile/tasks/route";
import { GET as checklistsApi, POST as checklistsPost } from "@/app/api/mobile/manager/checklists/route";
import { POST as checklistPost } from "@/app/api/mobile/manager/checklists/[id]/route";
import { GET as taskOptions } from "@/app/api/mobile/manager/tasks/options/route";
import { GET as mobileProjects, POST as mobileProjectPost } from "@/app/api/mobile/manager/tasks/projects/route";
import { GET as mobileRecurring, POST as mobileRecurringPost } from "@/app/api/mobile/manager/tasks/recurring/route";
import { GET as mobileUpdates } from "@/app/api/mobile/me/updates/route";
import { createMobileSessionToken } from "@/lib/auth/session";
import type { TaskActor } from "@/lib/tasks/access";

const SECRET = "battend-tasks-runtime-secret-1234567890-abcdef";
const HASH = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const db = new PrismaClient();
const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const ids: Record<string, string> = {};
const actors: Record<string, TaskActor> = {};

async function makeTenant(key: string) {
  const tenantId = (await db.tenant.create({ data: { name: `Tasks ${key}`, slug: `tasks-${key}-${unique}`, ownerEmail: `${key}-owner-${unique}@t.test`, ownerName: "O", ownerPhone: "+201000000888", status: "ACTIVE" } })).id;
  await db.companySettings.create({ data: { companyId: tenantId, timezone: "Africa/Cairo" } });
  const now = new Date();
  await db.subscription.create({ data: { tenantId, planId: ids.plan, status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodStart: now, currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000), monthlyAmount: 1, annualAmount: 10 } });
  return tenantId;
}

async function makeUser(tenantId: string, key: string, role: string, employee?: { branchId?: string | null; departmentId?: string | null; login?: boolean }) {
  let employeeId: string | undefined;
  if (employee) {
    employeeId = (await db.employee.create({ data: { companyId: tenantId, employeeCode: `${key}-${unique}`, fullName: `Emp ${key}`, status: "ACTIVE", branchId: employee.branchId ?? null, departmentId: employee.departmentId ?? null } })).id;
    ids[`${key}Emp`] = employeeId;
  }
  if (employee && employee.login === false) return;
  const email = `${key}-${unique}@t.test`;
  const user = await db.user.create({ data: { companyId: tenantId, email, passwordHash: HASH, name: `User ${key}`, role: role as never, status: "ACTIVE", employeeId } });
  if (employeeId) await db.employee.update({ where: { id: employeeId }, data: { userId: user.id } });
  ids[key] = user.id;
  actors[key] = { companyId: tenantId, userId: user.id, role, email };
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  ids.plan = (await db.plan.create({ data: { slug: `tasks-${unique}`, name: "Tasks", priceMonthly: 1, priceAnnual: 10, maxBranches: 5, maxEmployees: 50, maxManagers: 5, maxKiosks: 1, isActive: true } })).id;
  const t = (ids.tenant = await makeTenant("a"));
  ids.other = await makeTenant("b");
  ids.branchA = (await db.branch.create({ data: { companyId: t, name: "Branch A", code: `A-${unique}`, latitude: 30, longitude: 31, geofenceRadius: 100, status: "ACTIVE" } })).id;
  ids.branchB = (await db.branch.create({ data: { companyId: t, name: "Branch B", code: `B-${unique}`, latitude: 30, longitude: 31, geofenceRadius: 100, status: "ACTIVE" } })).id;
  ids.deptOps = (await db.department.create({ data: { companyId: t, name: "Ops" } })).id;
  ids.deptSales = (await db.department.create({ data: { companyId: t, name: "Sales" } })).id;

  await makeUser(t, "owner", "COMPANY_OWNER");
  await makeUser(t, "hr", "HR_ADMIN");
  await makeUser(t, "bm", "BRANCH_MANAGER", { branchId: ids.branchA });
  await db.branch.update({ where: { id: ids.branchA }, data: { managerId: ids.bm } });
  await makeUser(t, "amira", "EMPLOYEE", { branchId: ids.branchA, departmentId: ids.deptOps });
  await makeUser(t, "bassem", "EMPLOYEE", { branchId: ids.branchB, departmentId: ids.deptSales });
  await makeUser(t, "carol", "EMPLOYEE", { branchId: ids.branchB, departmentId: ids.deptOps });
  await makeUser(t, "nologin", "EMPLOYEE", { branchId: ids.branchA, login: false });
  // A department lead given tasks.manage on Ops only, through IAM.
  await makeUser(t, "lead", "EMPLOYEE", { branchId: ids.branchB, departmentId: ids.deptOps });
  const role = await db.tenantRole.create({ data: { companyId: t, code: `OPS_LEAD_${unique}`, name: "Ops lead" } });
  await db.tenantRolePermission.createMany({ data: ["tasks.view", "tasks.manage", "company.view"].map((permissionKey) => ({ companyId: t, roleId: role.id, permissionKey })) });
  await db.userRoleAssignment.create({ data: { companyId: t, userId: ids.lead, roleId: role.id, scopeType: "DEPARTMENT", scopeId: ids.deptOps, scopeKey: ids.deptOps } });

  await makeUser(ids.other, "stranger", "COMPANY_OWNER");
  await makeUser(ids.other, "otheremp", "EMPLOYEE", {});
});

afterAll(async () => {
  for (const tenantId of [ids.tenant, ids.other].filter(Boolean)) {
    await db.taskFile.deleteMany({ where: { companyId: tenantId } });
    await db.taskTemplate.deleteMany({ where: { companyId: tenantId } });
    await db.taskChecklistItem.deleteMany({ where: { companyId: tenantId } });
    await db.taskEvent.deleteMany({ where: { companyId: tenantId } });
    await db.task.deleteMany({ where: { companyId: tenantId } });
    await db.schedule.deleteMany({ where: { companyId: tenantId } });
    await db.taskRecurrence.deleteMany({ where: { companyId: tenantId } });
    await db.taskProject.deleteMany({ where: { companyId: tenantId } });
    await db.fileAttachment.deleteMany({ where: { companyId: tenantId } });
    await db.notification.deleteMany({ where: { companyId: tenantId } });
    await db.auditLog.deleteMany({ where: { companyId: tenantId } });
    await db.userRoleAssignment.deleteMany({ where: { companyId: tenantId } });
    await db.tenantRolePermission.deleteMany({ where: { companyId: tenantId } });
    await db.tenantRole.deleteMany({ where: { companyId: tenantId } });
    await db.branch.updateMany({ where: { companyId: tenantId }, data: { managerId: null } });
    await db.user.deleteMany({ where: { companyId: tenantId } });
    await db.employee.deleteMany({ where: { companyId: tenantId } });
    await db.department.deleteMany({ where: { companyId: tenantId } });
    await db.divisionBranch.deleteMany({ where: { companyId: tenantId } });
    await db.division.deleteMany({ where: { companyId: tenantId } });
    await db.branch.deleteMany({ where: { companyId: tenantId } });
    await db.subscription.deleteMany({ where: { tenantId } });
    await db.tenant.delete({ where: { id: tenantId } });
  }
  if (ids.plan) await db.plan.delete({ where: { id: ids.plan } });
  await db.$disconnect();
});

const inAnHour = () => new Date(Date.now() + 3_600_000);

describe("assigning tasks", () => {
  it("a branch manager assigns within their branch and the employee is notified", async () => {
    const result = await createTask(actors.bm, { title: "Count the stock", description: "Shelves 1-4", priority: "HIGH", dueAt: inAnHour(), assigneeEmployeeId: ids.amiraEmp });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    ids.task1 = result.id;
    const task = await db.task.findUniqueOrThrow({ where: { id: result.id } });
    expect(task).toMatchObject({ status: "ASSIGNED", branchId: ids.branchA, departmentId: ids.deptOps, assigneeUserId: ids.amira, createdByUserId: ids.bm });
    expect(await db.notification.count({ where: { userId: ids.amira, eventType: "TASK_ASSIGNED" } })).toBe(1);
    expect(await db.taskEvent.count({ where: { taskId: result.id, type: "CREATED" } })).toBe(1);
    expect(await db.auditLog.count({ where: { companyId: ids.tenant, action: "TASK_CREATED", entityId: result.id } })).toBe(1);
  });

  it("refuses employees outside the manager's scope, other tenants and people without a login", async () => {
    expect(await createTask(actors.bm, { title: "x", assigneeEmployeeId: ids.bassemEmp })).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    expect(await createTask(actors.bm, { title: "x", assigneeEmployeeId: ids.otherempEmp })).toEqual({ ok: false, error: "EMPLOYEE_NOT_FOUND" });
    expect(await createTask(actors.stranger, { title: "x", assigneeEmployeeId: ids.amiraEmp })).toEqual({ ok: false, error: "EMPLOYEE_NOT_FOUND" });
    expect(await createTask(actors.bm, { title: "x", assigneeEmployeeId: ids.nologinEmp })).toEqual({ ok: false, error: "EMPLOYEE_NO_LOGIN" });
    expect(await createTask(actors.amira, { title: "x", assigneeEmployeeId: ids.amiraEmp })).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
  });

  it("a department-scoped lead can assign across branches inside the department only", async () => {
    const ok = await createTask(actors.lead, { title: "Ops checklist", assigneeEmployeeId: ids.carolEmp });
    expect(ok.ok).toBe(true);
    if (ok.ok) ids.task2 = ok.id;
    expect(await createTask(actors.lead, { title: "x", assigneeEmployeeId: ids.bassemEmp })).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
  });

  it("validates title, priority and due date", async () => {
    expect(await createTask(actors.hr, { title: " ", assigneeEmployeeId: ids.amiraEmp })).toEqual({ ok: false, error: "TITLE_REQUIRED" });
    expect(await createTask(actors.hr, { title: "x", priority: "CRITICAL", assigneeEmployeeId: ids.amiraEmp })).toEqual({ ok: false, error: "INVALID_PRIORITY" });
    expect(await createTask(actors.hr, { title: "x", dueAt: new Date(Date.now() - 86_400_000), assigneeEmployeeId: ids.amiraEmp })).toEqual({ ok: false, error: "DUE_IN_PAST" });
  });
});

describe("who sees what", () => {
  it("employees see only their own tasks", async () => {
    expect((await listMyTasks(actors.amira)).open.map((t) => t.id)).toEqual([ids.task1]);
    expect((await listMyTasks(actors.bassem)).open).toEqual([]);
    expect(await getTask(actors.bassem, ids.task1)).toBeNull();
    expect(await listTeamTasks(actors.amira)).toBeNull();
  });

  it("managers see their scope, HR and owners the company, other tenants nothing", async () => {
    const bm = (await listTeamTasks(actors.bm))!.tasks.map((t) => t.id);
    expect(bm).toContain(ids.task1);
    expect(bm).not.toContain(ids.task2);
    const lead = (await listTeamTasks(actors.lead))!.tasks.map((t) => t.id);
    expect(lead).toEqual(expect.arrayContaining([ids.task1, ids.task2]));
    const hr = (await listTeamTasks(actors.hr))!.tasks.map((t) => t.id);
    expect(hr).toEqual(expect.arrayContaining([ids.task1, ids.task2]));
    expect((await listTeamTasks(actors.stranger))!.tasks).toEqual([]);
    expect(await getTask(actors.stranger, ids.task1)).toBeNull();
  });

  it("filters by employee, branch, status, priority and overdue", async () => {
    expect((await listTeamTasks(actors.hr, { employeeId: ids.carolEmp }))!.tasks.map((t) => t.id)).toEqual([ids.task2]);
    expect((await listTeamTasks(actors.hr, { branchId: ids.branchA }))!.tasks.map((t) => t.id)).toEqual([ids.task1]);
    expect((await listTeamTasks(actors.hr, { priority: "HIGH" }))!.tasks.map((t) => t.id)).toEqual([ids.task1]);
    expect((await listTeamTasks(actors.hr, { status: "COMPLETED" }))!.tasks).toEqual([]);
    // Two hours later, the 1-hour task is overdue.
    const later = new Date(Date.now() + 2 * 3_600_000);
    const overdue = await listTeamTasks(actors.hr, { due: "overdue" }, later);
    expect(overdue!.tasks.map((t) => t.id)).toEqual([ids.task1]);
    expect(overdue!.summary.overdue).toBe(1);
  });
});

describe("working and reviewing", () => {
  it("only the assignee moves the work forward, in order", async () => {
    expect(await transitionTask(actors.bm, ids.task1, { action: "start" })).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(await transitionTask(actors.bassem, ids.task1, { action: "start" })).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await transitionTask(actors.amira, ids.task1, { action: "submit", comment: "done" })).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    expect(await transitionTask(actors.amira, ids.task1, { action: "start" })).toMatchObject({ ok: true, status: "IN_PROGRESS" });
    expect(await transitionTask(actors.amira, ids.task1, { action: "submit", comment: "" })).toEqual({ ok: false, error: "COMMENT_REQUIRED" });
    const file = new File([PNG], "shelf.png", { type: "image/png" });
    expect(await transitionTask(actors.amira, ids.task1, { action: "submit", comment: "Counted, 2 missing", file })).toMatchObject({ ok: true, status: "SUBMITTED" });
    expect(await db.notification.count({ where: { userId: ids.bm, eventType: "TASK_SUBMITTED" } })).toBe(1);
  });

  it("the submitted file is visible to the task's people only", async () => {
    const event = await db.taskEvent.findFirstOrThrow({ where: { taskId: ids.task1, type: "SUBMITTED" }, include: { files: true } });
    expect(event.files).toHaveLength(1);
    const meta = await db.fileAttachment.findUniqueOrThrow({ where: { id: event.files[0].attachmentId }, select: { id: true, companyId: true, employeeId: true, uploadedById: true, purpose: true } });
    const viewer = (key: string) => ({ companyId: actors[key].companyId, userId: actors[key].userId, role: actors[key].role });
    expect(await canViewAttachment(viewer("bm"), meta)).toBe(true);
    expect(await canViewAttachment(viewer("hr"), meta)).toBe(true);
    expect(await canViewAttachment(viewer("bassem"), meta)).toBe(false);
    expect(await canViewAttachment(viewer("stranger"), meta)).toBe(false);
  });

  it("a manager in scope requests changes (with a comment), then approves the resubmission", async () => {
    expect(await transitionTask(actors.amira, ids.task1, { action: "approve" })).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(await transitionTask(actors.lead, ids.task1, { action: "request_changes", comment: "" })).toEqual({ ok: false, error: "COMMENT_REQUIRED" });
    expect(await transitionTask(actors.lead, ids.task1, { action: "request_changes", comment: "Recount shelf 3" })).toMatchObject({ ok: true, status: "CHANGES_REQUESTED" });
    expect(await db.notification.count({ where: { userId: ids.amira, eventType: "TASK_CHANGES_REQUESTED" } })).toBe(1);
    expect(await transitionTask(actors.amira, ids.task1, { action: "submit", comment: "Recounted" })).toMatchObject({ ok: true, status: "SUBMITTED" });
    expect(await transitionTask(actors.bm, ids.task1, { action: "approve" })).toMatchObject({ ok: true, status: "COMPLETED" });
    // Already decided: a second decision loses.
    expect(await transitionTask(actors.hr, ids.task1, { action: "approve" })).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    const task = await db.task.findUniqueOrThrow({ where: { id: ids.task1 } });
    expect(task.reviewedByUserId).toBe(ids.bm);
    expect(task.completedAt).toBeTruthy();
    expect(await db.notification.count({ where: { userId: ids.amira, eventType: "TASK_APPROVED" } })).toBe(1);
  });

  it("keeps the whole history in order and audits manager decisions", async () => {
    await expect(commentOnTask(actors.bassem, ids.task1, "hi")).resolves.toEqual({ ok: false, error: "NOT_FOUND" });
    expect((await commentOnTask(actors.amira, ids.task1, "Thanks")).ok).toBe(true);
    const types = (await db.taskEvent.findMany({ where: { taskId: ids.task1 }, orderBy: { createdAt: "asc" } })).map((e) => e.type);
    expect(types).toEqual(["CREATED", "STARTED", "SUBMITTED", "CHANGES_REQUESTED", "SUBMITTED", "APPROVED", "COMMENTED"]);
    const audited = (await db.auditLog.findMany({ where: { companyId: ids.tenant, entityId: ids.task1 } })).map((a) => a.action).sort();
    expect(audited).toEqual(["TASK_APPROVED", "TASK_CHANGES_REQUESTED", "TASK_CREATED"]);
  });

  it("a manager cannot review a task assigned to themselves", async () => {
    const own = await createTask(actors.hr, { title: "Self", assigneeEmployeeId: ids.leadEmp });
    expect(own.ok).toBe(true);
    const leadTask = own.ok ? own.id : "";
    await transitionTask(actors.lead, leadTask, { action: "start" });
    await transitionTask(actors.lead, leadTask, { action: "submit", comment: "done" });
    expect(await transitionTask(actors.lead, leadTask, { action: "approve" })).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(await transitionTask(actors.hr, leadTask, { action: "cancel" })).toMatchObject({ ok: true, status: "CANCELLED" });
    expect(await db.notification.count({ where: { userId: ids.lead, eventType: "TASK_CANCELLED" } })).toBe(1);
  });
});

describe("reminders", () => {
  it("sends one due-soon reminder per open task", async () => {
    const soon = await createTask(actors.hr, { title: "Due soon", dueAt: new Date(Date.now() + 2 * 3_600_000), assigneeEmployeeId: ids.bassemEmp });
    expect(soon.ok).toBe(true);
    const first = await sendDueTaskReminders({ companyId: ids.tenant });
    const second = await sendDueTaskReminders({ companyId: ids.tenant });
    expect(first.sent).toBeGreaterThanOrEqual(1);
    expect(second.sent).toBe(0);
    expect(await db.notification.count({ where: { userId: ids.bassem, eventType: "TASK_DUE_SOON" } })).toBe(1);
  });
});

describe("staff app API", () => {
  it("the assignee submits from the app; others get 404", async () => {
    const created = await createTask(actors.bm, { title: "App task", assigneeEmployeeId: ids.amiraEmp });
    const taskId = created.ok ? created.id : "";
    const token = (key: string) => createMobileSessionToken({ sub: ids[key], kind: "tenant", role: actors[key].role, tenantId: actors[key].companyId, name: key, email: actors[key].email });
    const call = async (key: string, method: "GET" | "POST", body?: unknown) => {
      const request = new NextRequest(`http://localhost/api/mobile/tasks/${taskId}`, {
        method,
        headers: { authorization: `Bearer ${await token(key)}`, "content-type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const params = { params: Promise.resolve({ id: taskId }) };
      return method === "GET" ? mobileTask(request, params) : mobileTaskPost(request, params);
    };
    expect((await call("bassem", "GET")).status).toBe(404);
    const mine = await (await call("amira", "GET")).json();
    expect(mine.task.actions).toEqual(["start"]);
    expect((await call("amira", "POST", { action: "start" })).status).toBe(200);
    expect((await call("amira", "POST", { action: "approve" })).status).toBe(409);
    expect((await call("amira", "POST", { action: "submit", comment: "Done from the app" })).status).toBe(200);
    expect((await db.task.findUniqueOrThrow({ where: { id: taskId } })).status).toBe("SUBMITTED");
    // The branch manager reviews it from the app; an employee cannot.
    const list = await managerTasks(new NextRequest("http://localhost/api/mobile/manager/tasks?view=review", { headers: { authorization: `Bearer ${await token("bm")}` } }));
    expect((await list.json()).tasks.map((t: { id: string }) => t.id)).toContain(taskId);
    const decide = async (key: string, body: unknown) => managerDecide(new NextRequest(`http://localhost/api/mobile/manager/tasks/${taskId}`, { method: "POST", headers: { authorization: `Bearer ${await token(key)}`, "content-type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({ id: taskId }) });
    expect((await decide("amira", { action: "approve" })).status).toBe(403);
    expect((await decide("bm", { action: "request_changes", comment: "" })).status).toBe(422);
    expect((await decide("bm", { action: "approve" })).status).toBe(200);
    expect((await db.task.findUniqueOrThrow({ where: { id: taskId } })).status).toBe("COMPLETED");
  });
});

describe("managers give tasks from the staff app", () => {
  const auth = async (key: string) => `Bearer ${await createMobileSessionToken({ sub: ids[key], kind: "tenant", role: actors[key].role, tenantId: actors[key].companyId, name: key, email: actors[key].email })}`;
  const url = "http://localhost/api/mobile/manager/tasks";
  const get = async (key: string, path = "") => new NextRequest(url + path, { headers: { authorization: await auth(key) } });
  const post = async (key: string, body: unknown, path = "") => new NextRequest(url + path, { method: "POST", headers: { authorization: await auth(key), "content-type": "application/json" }, body: JSON.stringify(body) });
  const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date(Date.now() + 86_400_000));

  it("offers only the manager's own people, and nothing to an employee", async () => {
    const options = await (await taskOptions(await get("bm", "/options"))).json();
    const people = options.people.map((p: { id: string }) => p.id);
    expect(people).toContain(ids.amiraEmp);
    expect(people).not.toContain(ids.bassemEmp);
    expect(people).not.toContain(ids.otherempEmp);
    expect(options.people.find((p: { id: string }) => p.id === ids.nologinEmp).hasLogin).toBe(false);
    expect((await taskOptions(await get("amira", "/options"))).status).toBe(403);
    expect((await taskOptions(new NextRequest(url + "/options"))).status).toBe(401);
  });

  it("creates one with a project, steps and a due time on the company's clock; then edits and comments", async () => {
    const project = await (await mobileProjectPost(await post("bm", { name: `Opening ${unique}` }, "/projects"))).json();
    expect(project.ok).toBe(true);
    const res = await managerCreate(await post("bm", { title: "Open the branch", assigneeEmployeeIds: [ids.amiraEmp], priority: "HIGH", dueYmd: tomorrow, dueTime: "09:30", checklist: ["Lights", "Till"], projectId: project.id, templateName: `Opening ${unique}` }));
    expect(await res.json()).toEqual({ ok: true, templateSaved: true });
    const task = await db.task.findFirstOrThrow({ where: { companyId: ids.tenant, title: "Open the branch" }, include: { checklist: true } });
    expect(task).toMatchObject({ assigneeUserId: ids.amira, createdByUserId: ids.bm, priority: "HIGH", projectId: project.id });
    expect(task.checklist).toHaveLength(2);
    const params = { params: Promise.resolve({ id: task.id }) };
    const detail = (await (await managerTask(await get("bm", `/${task.id}`), params)).json()).task;
    expect(detail).toMatchObject({ dueYmd: tomorrow, dueTime: "09:30", canEdit: true, project: { id: project.id } });
    expect((await managerDecide(await post("bm", { action: "comment", comment: "Key is with security" }, `/${task.id}`), params)).status).toBe(200);
    expect((await managerDecide(await post("bm", { action: "edit", title: "Open the branch early", dueYmd: tomorrow, dueTime: "08:00", priority: "URGENT", projectId: project.id }, `/${task.id}`), params)).status).toBe(200);
    expect(await db.task.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({ title: "Open the branch early", priority: "URGENT", assigneeUserId: ids.amira });
    expect((await managerDecide(await post("amira", { action: "edit", title: "Mine" }, `/${task.id}`), params)).status).toBeGreaterThanOrEqual(403);
    expect((await (await mobileProjects(await get("bm", "/projects"))).json()).projects.find((p: { id: string }) => p.id === project.id)).toMatchObject({ total: 1, done: 0 });
    // The employee's updates open "my task".
    const updates = (await (await mobileUpdates(new NextRequest("http://localhost/api/mobile/me/updates", { headers: { authorization: await auth("amira") } }))).json()).updates;
    expect(updates.find((u: { taskId?: string; status: string }) => u.taskId === task.id && u.status === "TASK_ASSIGNED")).toMatchObject({ team: false });
  });

  it("puts requests about other people under the manager's own kind", async () => {
    await db.notification.createMany({ data: [
      { companyId: ids.tenant, userId: ids.bm, title: "Emp amira", body: "{}", eventType: "DEVICE_REQUESTED", channel: "IN_APP" },
      { companyId: ids.tenant, userId: ids.bm, title: "Case", body: "{}", eventType: "INVESTIGATION_OPENED", channel: "IN_APP" },
    ] });
    const { updates } = await (await mobileUpdates(new NextRequest("http://localhost/api/mobile/me/updates", { headers: { authorization: await auth("bm") } }))).json();
    const kind = (status: string) => updates.find((u: { status: string }) => u.status === status)?.kind;
    expect(kind("DEVICE_REQUESTED")).toBe("MANAGER");
    expect(kind("INVESTIGATION_OPENED")).toBe("CASE");
    expect(updates.find((u: { status: string }) => u.status === "TASK_SUBMITTED")).toMatchObject({ team: true });
  });

  it("takes files with the task", async () => {
    const form = new FormData();
    form.set("payload", JSON.stringify({ title: "With a photo", assigneeEmployeeIds: [ids.amiraEmp] }));
    form.append("documents", new File([PNG], "shelf.png", { type: "image/png" }));
    const res = await managerCreate(new NextRequest(url, { method: "POST", headers: { authorization: await auth("bm") }, body: form }));
    expect(res.status).toBe(200);
    const task = await db.task.findFirstOrThrow({ where: { companyId: ids.tenant, title: "With a photo" }, include: { files: true } });
    expect(task.files).toHaveLength(1);
  });

  it("refuses people out of scope, employees and bad dates", async () => {
    expect((await managerCreate(await post("bm", { title: "x", assigneeEmployeeIds: [ids.bassemEmp] }))).status).toBe(403);
    expect((await managerCreate(await post("bm", { title: "x", assigneeEmployeeIds: [ids.amiraEmp, ids.otherempEmp] }))).status).toBe(422);
    expect((await managerCreate(await post("amira", { title: "x", assigneeEmployeeIds: [ids.amiraEmp] }))).status).toBe(403);
    expect(await (await managerCreate(await post("bm", { title: "x", assigneeEmployeeIds: [ids.amiraEmp], dueYmd: "soon" }))).json()).toEqual({ error: "INVALID_DUE" });
    expect((await mobileProjectPost(await post("amira", { name: "Mine" }, "/projects"))).status).toBe(403);
  });

  it("sets a repeating task and pauses it", async () => {
    expect((await managerCreate(await post("bm", { title: "Clean the fridge", assigneeEmployeeIds: [ids.amiraEmp], dueTime: "23:59", repeat: { frequency: "DAILY" } }))).status).toBe(200);
    const list = async (key: string) => (await (await mobileRecurring(await get(key, "/recurring"))).json()).items ?? [];
    const item = (await list("bm")).find((r: { title: string }) => r.title === "Clean the fridge");
    expect(item).toMatchObject({ frequency: "DAILY", active: true });
    expect((await list("stranger")).map((r: { id: string }) => r.id)).not.toContain(item.id);
    expect((await mobileRecurringPost(await post("amira", { id: item.id, active: false }, "/recurring"))).status).toBe(403);
    expect((await mobileRecurringPost(await post("bm", { id: item.id, active: false }, "/recurring"))).status).toBe(200);
    expect((await list("bm")).find((r: { id: string }) => r.id === item.id).active).toBe(false);
  });
});

describe("isolation from attendance and payroll", () => {
  it("no punches, attendance days, payroll lines or adjustments were created", async () => {
    const companyId = ids.tenant;
    expect(await db.punch.count({ where: { companyId } })).toBe(0);
    expect(await db.attendanceDay.count({ where: { companyId } })).toBe(0);
    expect(await db.payrollRunLine.count({ where: { companyId } })).toBe(0);
    expect(await db.payrollAdjustment.count({ where: { companyId } })).toBe(0);
  });
});


describe("directorates", () => {
  it("a directorate manager assigns and reviews across its branches and departments only", async () => {
    const created = await createDivision(ids.tenant, { name: `Operations ${unique}` });
    expect(created.ok).toBe(true);
    ids.division = created.ok ? created.id : "";
    // Ops department moves in (Amira and Carol follow it); Bassem (Sales) is added directly.
    const updated = await updateDivision(ids.tenant, ids.division, { managerUserId: ids.bassem, branchIds: [ids.branchA, ids.branchB], departmentIds: [ids.deptOps] });
    expect(updated.ok).toBe(true);
    expect((await db.employee.findUniqueOrThrow({ where: { id: ids.carolEmp } })).divisionId).toBe(ids.division);
    // An employee whose department sits in a directorate cannot be pulled out directly.
    expect(await setDivisionMembers(ids.tenant, ids.division, [], [ids.carolEmp])).toMatchObject({ ok: false, error: "IN_DEPARTMENT_OF_DIVISION" });
    // Bassem (an EMPLOYEE in Sales) now manages the directorate.

    const inDivision = await createTask(actors.bassem, { title: "Division work", assigneeEmployeeId: ids.carolEmp });
    expect(inDivision.ok).toBe(true);
    // Branch A's manager still cannot reach Carol (branch B).
    expect((await listTeamTasks(actors.bm))!.tasks.map((t) => t.id)).not.toContain(inDivision.ok ? inDivision.id : "");
    // Outside the directorate: refused.
    await makeUser(ids.tenant, "outsider", "EMPLOYEE", { branchId: ids.branchB, departmentId: ids.deptSales });
    expect(await createTask(actors.bassem, { title: "x", assigneeEmployeeId: ids.outsiderEmp })).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    // View access to the directorate's people, nothing more.
    const who = { companyId: ids.tenant, userId: ids.bassem, legacyRole: "EMPLOYEE" };
    const attendance = await getPermissionAccessScopes({ ...who, permission: "attendance.team.view" });
    expect(attendance.departmentIds).toContain(ids.deptOps);
    expect(attendance.departmentIds).not.toContain(ids.deptSales);
    expect((await evaluatePermission({ ...who, permission: "attendance.team.view", scope: { departmentId: ids.deptOps, targetUserId: ids.carol } })).allowed).toBe(true);
    expect((await evaluatePermission({ ...who, permission: "attendance.team.view", scope: { departmentId: ids.deptSales, targetUserId: ids.outsider } })).allowed).toBe(false);
    expect((await evaluatePermission({ ...who, permission: "leave.approve", scope: { departmentId: ids.deptOps, targetUserId: ids.carol } })).allowed).toBe(true);
    // Someone added to the directorate directly (no department in it) is covered by person.
    expect((await setDivisionMembers(ids.tenant, ids.division, [ids.outsiderEmp], [])).ok).toBe(true);
    expect((await evaluatePermission({ ...who, permission: "employees.view", scope: { departmentId: ids.deptSales, targetUserId: ids.outsider } })).allowed).toBe(true);
    // …and appears in the employee list and live pages' filter.
    const viewScope = await getPermissionAccessScopes({ ...who, permission: "employees.view" });
    expect(viewScope.divisionIds).toEqual([ids.division]);
    const listed = await db.employee.findMany({ where: employeeDirectoryWhere(ids.tenant, ids.bassem, viewScope)!, select: { id: true } });
    expect(listed.map((e) => e.id)).toEqual(expect.arrayContaining([ids.outsiderEmp, ids.carolEmp, ids.amiraEmp]));
    expect((await getPermissionAccessScopes({ ...who, permission: "payroll.manage" })).divisionIds ?? []).toEqual([]);
    await setDivisionMembers(ids.tenant, ids.division, [], [ids.outsiderEmp]);
    expect(await getEffectivePermissions(who)).toEqual(expect.arrayContaining(["tasks.view", "attendance.team.view"]));
    expect(await getEffectivePermissions(who)).not.toContain("payroll.manage");
    // Switching the directorate off removes the manager's reach.
    await updateDivision(ids.tenant, ids.division, { active: false });
    expect(await createTask(actors.bassem, { title: "x", assigneeEmployeeId: ids.carolEmp })).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    await updateDivision(ids.tenant, ids.division, { active: true });
  });
});

describe("stronger reports", () => {
  it("assigns one task per person in a batch, sharing the brief file", async () => {
    const brief = new File([PNG], "plan.png", { type: "image/png" });
    const result = await createTasks(actors.hr, { title: "Weekly cleaning", assigneeEmployeeIds: [ids.amiraEmp, ids.carolEmp], checklist: "Floor\nFridge", requiresPhoto: "on", files: [brief] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.ids).toHaveLength(2);
    const tasks = await db.task.findMany({ where: { id: { in: result.ids } }, include: { files: true, checklist: true } });
    expect(new Set(tasks.map((t) => t.batchId)).size).toBe(1);
    expect(new Set(tasks.flatMap((t) => t.files.map((f) => f.attachmentId))).size).toBe(1);
    expect(tasks.every((t) => t.checklist.length === 2 && t.requiresPhoto)).toBe(true);
    ids.batchTask = tasks.find((t) => t.assigneeEmployeeId === ids.amiraEmp)!.id;
    // A batch with one person out of scope is refused as a whole.
    expect(await createTasks(actors.bm, { title: "x", assigneeEmployeeIds: [ids.amiraEmp, ids.bassemEmp] })).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
  });

  it("'done' needs every step ticked and a photo; 'not done' closes as not completed", async () => {
    const id = ids.batchTask;
    await transitionTask(actors.amira, id, { action: "start" });
    expect(await transitionTask(actors.amira, id, { action: "submit", comment: "done", outcome: "DONE" })).toEqual({ ok: false, error: "CHECKLIST_INCOMPLETE" });
    const steps = await db.taskChecklistItem.findMany({ where: { taskId: id }, orderBy: { position: "asc" } });
    expect(await setChecklistItem(actors.outsider, id, steps[0].id, true)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await setChecklistItem(actors.hr, id, steps[0].id, true)).toEqual({ ok: false, error: "FORBIDDEN" });
    for (const step of steps) expect((await setChecklistItem(actors.amira, id, step.id, true)).ok).toBe(true);
    expect(await transitionTask(actors.amira, id, { action: "submit", comment: "done", outcome: "DONE" })).toEqual({ ok: false, error: "PHOTO_REQUIRED" });
    // Reporting "not done" is always possible, with the reason.
    expect(await transitionTask(actors.amira, id, { action: "submit", comment: "Fridge broken", outcome: "NOT_DONE" })).toMatchObject({ ok: true, status: "SUBMITTED" });
    expect(await transitionTask(actors.hr, id, { action: "approve" })).toMatchObject({ ok: true, status: "NOT_COMPLETED" });
    expect(await db.notification.count({ where: { userId: ids.amira, eventType: "TASK_CLOSED_NOT_DONE" } })).toBe(1);
    const report = await db.taskEvent.findFirstOrThrow({ where: { taskId: id, type: "SUBMITTED" } });
    expect(report.outcome).toBe("NOT_DONE");
  });

  it("accepts up to five photos with a 'done' report", async () => {
    const created = await createTask(actors.hr, { title: "Photos", requiresPhoto: true, assigneeEmployeeId: ids.carolEmp });
    const id = created.ok ? created.id : "";
    await transitionTask(actors.carol, id, { action: "start" });
    const photo = (n: number) => new File([PNG], `p${n}.png`, { type: "image/png" });
    expect(await transitionTask(actors.carol, id, { action: "submit", comment: "x", files: [1, 2, 3, 4, 5, 6].map(photo) })).toEqual({ ok: false, error: "TOO_MANY_FILES" });
    expect(await transitionTask(actors.carol, id, { action: "submit", comment: "All clean", outcome: "DONE", files: [1, 2, 3].map(photo) })).toMatchObject({ ok: true });
    expect(await db.taskFile.count({ where: { taskId: id, eventId: { not: null } } })).toBe(3);
  });

  it("the report counts done, not done and rates within the viewer's scope", async () => {
    const report = await taskReport(actors.hr, { groupBy: "employee" });
    expect(report).not.toBeNull();
    const amira = report!.rows.find((row) => row.key === ids.amiraEmp)!;
    expect(amira.completed).toBeGreaterThanOrEqual(1);
    expect(amira.notCompleted).toBe(1);
    expect(amira.changesRequested).toBe(1);
    expect(report!.total.assigned).toBeGreaterThanOrEqual(report!.rows.reduce((n, r) => n + r.assigned, 0));
    // A branch manager's report only has their branch's people.
    const bm = await taskReport(actors.bm, { groupBy: "employee" });
    expect(bm!.rows.every((row) => row.key === ids.amiraEmp || row.key === ids.nologinEmp)).toBe(true);
    expect(await taskReport(actors.amira, {})).toBeNull();
  });
});

describe("recurring tasks and templates", () => {
  // 2030-01-07 is a Monday.
  const at = (ymd: string, hm = "08:00") => new Date(`${ymd}T${hm}:00Z`);
  const count = (recurrenceId: string) => db.task.count({ where: { recurrenceId } });

  it("creates the task on each chosen weekday, once a day, in the manager's name", async () => {
    const result = await createRecurrence(actors.bm, { title: "Open the shop checklist", checklist: "Lights\nCash drawer", assigneeEmployeeIds: [ids.amiraEmp], frequency: "WEEKLY", weekdays: ["MONDAY", "WEDNESDAY"], dueTime: "10:00" }, at("2030-01-07"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    ids.rec = result.id;
    expect(await count(result.id)).toBe(1); // today's, right away
    const task = await db.task.findFirstOrThrow({ where: { recurrenceId: result.id } });
    expect(task).toMatchObject({ assigneeUserId: ids.amira, createdByUserId: ids.bm, status: "ASSIGNED" });
    expect(await db.taskChecklistItem.count({ where: { taskId: task.id } })).toBe(2);

    await generateRecurringTasks({ companyId: ids.tenant, now: at("2030-01-07", "15:00") });
    await Promise.all([generateRecurringTasks({ companyId: ids.tenant, now: at("2030-01-07", "16:00") }), generateRecurringTasks({ companyId: ids.tenant, now: at("2030-01-07", "16:00") })]);
    expect(await count(result.id)).toBe(1);
    await generateRecurringTasks({ companyId: ids.tenant, now: at("2030-01-08") }); // Tuesday
    expect(await count(result.id)).toBe(1);
    await generateRecurringTasks({ companyId: ids.tenant, now: at("2030-01-09") }); // Wednesday
    expect(await count(result.id)).toBe(2);
  });

  it("validates the schedule and the manager's scope", async () => {
    const base = { title: "X", assigneeEmployeeIds: [ids.amiraEmp] };
    expect(await createRecurrence(actors.bm, { ...base, frequency: "WEEKLY" }, at("2030-01-07"))).toEqual({ ok: false, error: "WEEKDAYS_REQUIRED" });
    expect(await createRecurrence(actors.bm, { ...base, frequency: "MONTHLY", monthDay: 31 }, at("2030-01-07"))).toEqual({ ok: false, error: "INVALID_MONTH_DAY" });
    expect(await createRecurrence(actors.bm, { ...base, frequency: "HOURLY" }, at("2030-01-07"))).toEqual({ ok: false, error: "INVALID_FREQUENCY" });
    expect(await createRecurrence(actors.bm, { ...base, frequency: "DAILY", startYmd: "2030-01-01" }, at("2030-01-07"))).toEqual({ ok: false, error: "INVALID_DATES" });
    expect(await createRecurrence(actors.bm, { ...base, frequency: "DAILY", assigneeEmployeeIds: [ids.bassemEmp] }, at("2030-01-07"))).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    expect(await createRecurrence(actors.amira, { ...base, frequency: "DAILY" }, at("2030-01-07"))).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
  });

  it("a paused schedule creates nothing; only its people's managers see and pause it", async () => {
    expect(await setRecurrenceActive(actors.amira, ids.rec, false)).toEqual({ ok: false, error: "FORBIDDEN" });
    expect((await listRecurrences(actors.carol)).some((r) => r.id === ids.rec)).toBe(false);
    expect((await listRecurrences(actors.lead)).some((r) => r.id === ids.rec)).toBe(true); // Ops lead: amira is in Ops
    expect((await listRecurrences(actors.hr)).some((r) => r.id === ids.rec)).toBe(true);
    expect((await setRecurrenceActive(actors.bm, ids.rec, false)).ok).toBe(true);
    await generateRecurringTasks({ companyId: ids.tenant, now: at("2030-01-14") });
    expect(await count(ids.rec)).toBe(2);
    expect(await db.auditLog.count({ where: { companyId: ids.tenant, action: { in: ["TASK_RECURRENCE_CREATED", "TASK_RECURRENCE_PAUSED"] }, entityId: ids.rec } })).toBe(2);
  });

  it("stops when its manager's account is no longer active", async () => {
    const result = await createRecurrence(actors.lead, { title: "Daily ops note", assigneeEmployeeIds: [ids.carolEmp], frequency: "DAILY", startYmd: "2030-02-01" }, at("2030-01-07"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    await db.user.update({ where: { id: ids.lead }, data: { status: "SUSPENDED" } });
    await generateRecurringTasks({ companyId: ids.tenant, now: at("2030-02-01") });
    await db.user.update({ where: { id: ids.lead }, data: { status: "ACTIVE" } });
    expect(await count(result.id)).toBe(0);
    expect((await db.taskRecurrence.findUniqueOrThrow({ where: { id: result.id } })).lastError).toBe("MANAGER_INACTIVE");
  });

  it("templates: unique names, deleted by their creator or a company-wide manager", async () => {
    const made = await createTemplate(actors.bm, { name: "Closing", title: "Close the shop", checklist: "Lock\nAlarm", requiresPhoto: true });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(await createTemplate(actors.lead, { name: "Closing", title: "Other" })).toEqual({ ok: false, error: "NAME_TAKEN" });
    expect(await createTemplate(actors.bm, { name: "", title: "x" })).toEqual({ ok: false, error: "NAME_REQUIRED" });
    expect(await db.taskTemplate.findUniqueOrThrow({ where: { id: made.id } })).toMatchObject({ checklist: ["Lock", "Alarm"], requiresPhoto: true });
    expect(await deleteTemplate(actors.lead, made.id)).toEqual({ ok: false, error: "FORBIDDEN" });
    expect((await deleteTemplate(actors.owner, made.id)).ok).toBe(true);
  });
});

describe("work checklists", () => {
  // Far from the other tests' days: Monday 3 June 2030.
  const at = (ymd: string, hm = "09:00") => new Date(`${ymd}T${hm}:00+03:00`);
  const input = { title: "Opening", items: ["Lights", "Till", "Fridge"], weekdays: [], dueTime: "17:00" };
  const today = async (key: string, now: Date) => (await listMyTasks(actors[key], now)).checklists.filter((c) => c.title.startsWith("Opening"));

  it("gives each person their own list, only within the manager's team", async () => {
    expect(await createChecklist(actors.bm, { ...input, assigneeEmployeeIds: [ids.bassemEmp] }, at("2030-06-03"))).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    expect(await createChecklist(actors.amira, { ...input, assigneeEmployeeIds: [ids.amiraEmp] }, at("2030-06-03"))).toEqual({ ok: false, error: "OUT_OF_SCOPE" });
    expect(await createChecklist(actors.bm, { ...input, items: [], assigneeEmployeeIds: [ids.amiraEmp] }, at("2030-06-03"))).toEqual({ ok: false, error: "CHECKLIST_REQUIRED" });
    expect(await createChecklist(actors.owner, { ...input, assigneeEmployeeIds: [ids.amiraEmp, ids.carolEmp] }, at("2030-06-03"))).toMatchObject({ ok: true });
    const all = (await listChecklists(actors.owner, {}, at("2030-06-03")))!;
    expect(all.map((c) => c.employee.id).sort()).toEqual([ids.amiraEmp, ids.carolEmp].sort());
    expect((await listChecklists(actors.bm, {}, at("2030-06-03")))!.map((c) => c.employee.id)).toEqual([ids.amiraEmp]);
    expect(await listChecklists(actors.stranger, {}, at("2030-06-03"))).toEqual([]);
    expect(await listChecklists(actors.amira, {}, at("2030-06-03"))).toBeNull();
    ids.list = all.find((c) => c.employee.id === ids.amiraEmp)!.id;
    ids.carolList = all.find((c) => c.employee.id === ids.carolEmp)!.id;
  });

  it("completes with the last tick, needs no start or review, and can be corrected", async () => {
    const now = at("2030-06-03", "10:00");
    const [list] = await today("amira", now);
    // Two quick ticks at once, then the last one.
    await Promise.all(list.checklist.slice(0, 2).map((i) => setChecklistItem(actors.amira, list.id, i.id, true, now)));
    expect((await today("amira", now))[0].status).toBe("IN_PROGRESS");
    expect(await setChecklistItem(actors.bm, list.id, list.checklist[2].id, true, now)).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(await setChecklistItem(actors.amira, list.id, list.checklist[2].id, true, now)).toMatchObject({ ok: true });
    expect((await today("amira", now))[0].status).toBe("COMPLETED");
    await setChecklistItem(actors.amira, list.id, list.checklist[2].id, false, now);
    expect((await today("amira", now))[0].status).toBe("IN_PROGRESS");
    expect(await transitionTask(actors.amira, list.id, { action: "submit", comment: "x" }, now)).toEqual({ ok: false, error: "INVALID_TRANSITION" });
    expect((await getTask(actors.amira, list.id, now))!.actions).toEqual([]);
    // Not among the tasks, on either side.
    expect((await listMyTasks(actors.amira, now)).open.some((t) => t.id === list.id)).toBe(false);
    expect((await listTeamTasks(actors.bm, { includeClosed: true }, now))!.tasks.some((t) => t.id === list.id)).toBe(false);
    expect((await listChecklists(actors.bm, {}, now))![0].today).toMatchObject({ done: 2, total: 3, state: "OPEN" });
  });

  it("an edit changes today's list and keeps the ticks", async () => {
    const now = at("2030-06-03", "11:00");
    expect(await editChecklist(actors.lead, ids.carolList, { ...input, title: "Opening" }, now)).toMatchObject({ ok: true });
    expect(await editChecklist(actors.stranger, ids.list, input, now)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await editChecklist(actors.amira, ids.list, input, now)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await editChecklist(actors.bm, ids.list, { ...input, title: "Opening the shop", items: ["Till", "Lights"] }, now)).toMatchObject({ ok: true });
    const [list] = await today("amira", now);
    expect(list).toMatchObject({ title: "Opening the shop", status: "COMPLETED" });
    expect(list.checklist.map((i) => i.label)).toEqual(["Till", "Lights"]);
  });

  it("comes back every working day, closes a missed day, and skips days off", async () => {
    await generateRecurringTasks({ companyId: ids.tenant, now: at("2030-06-04") });
    await generateRecurringTasks({ companyId: ids.tenant, now: at("2030-06-04", "12:00") });
    expect(await today("amira", at("2030-06-04"))).toHaveLength(1);
    const daily = await db.notification.count({ where: { companyId: ids.tenant, userId: ids.amira, title: "Opening the shop" } });
    expect(daily).toBe(0); // Told once, when it was set up under its first name.
    // Still open a few hours after the end time; closed after that.
    const [tuesday] = await today("amira", at("2030-06-04"));
    await closePastChecklists({ companyId: ids.tenant, now: at("2030-06-04", "20:00") });
    expect((await db.task.findUniqueOrThrow({ where: { id: tuesday.id } })).status).toBe("ASSIGNED");
    await closePastChecklists({ companyId: ids.tenant, now: at("2030-06-05", "01:00") });
    expect((await db.task.findUniqueOrThrow({ where: { id: tuesday.id } })).status).toBe("NOT_COMPLETED");
    expect(await setChecklistItem(actors.amira, tuesday.id, tuesday.checklist[0].id, true, at("2030-06-05", "01:00"))).toEqual({ ok: false, error: "INVALID_TRANSITION" });

    await db.schedule.create({ data: { companyId: ids.tenant, employeeId: ids.amiraEmp, branchId: ids.branchA, date: new Date("2030-06-05T00:00:00Z"), expectedStart: at("2030-06-05"), expectedEnd: at("2030-06-05", "17:00"), status: "OFF" } });
    await generateRecurringTasks({ companyId: ids.tenant, now: at("2030-06-05") });
    expect(await today("amira", at("2030-06-05"))).toHaveLength(0);
    expect((await listChecklists(actors.bm, {}, at("2030-06-05")))![0].history.map((h) => [h.ymd, h.state])).toEqual([["2030-06-04", "MISSED"], ["2030-06-03", "DONE"]]);
    await db.schedule.deleteMany({ where: { companyId: ids.tenant, employeeId: ids.amiraEmp } });
  });

  it("stops and starts again", async () => {
    const now = at("2030-06-06");
    await generateRecurringTasks({ companyId: ids.tenant, now });
    expect(await setChecklistActive(actors.bm, ids.list, false, now)).toMatchObject({ ok: true });
    expect(await today("amira", now)).toHaveLength(0);
    expect(await setChecklistActive(actors.bm, ids.list, true, now)).toMatchObject({ ok: true });
    expect(await today("amira", now)).toHaveLength(1);
  });

  it("works over the staff app", async () => {
    const req = async (key: string, url: string, body?: unknown) => new NextRequest(`http://test${url}`, {
      method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined,
      headers: { authorization: `Bearer ${await createMobileSessionToken({ sub: actors[key].userId, kind: "tenant", role: actors[key].role, email: actors[key].email, tenantId: actors[key].companyId, name: key })}`, "content-type": "application/json" },
    });
    const made = await checklistsPost(await req("lead", "/c", { title: "Close up", items: ["Doors"], assigneeEmployeeIds: [ids.carolEmp], dueTime: "23:59" }));
    expect(made.status).toBe(200);
    const { id } = await made.json();
    const rows = (await (await checklistsApi(await req("lead", "/c"))).json()).items;
    expect(rows.find((r: { id: string }) => r.id === id)).toMatchObject({ title: "Close up", active: true, today: { done: 0, total: 1, state: "OPEN" } });
    const mine = await (await myTasksApi(await req("carol", "/t"))).json();
    const list = mine.checklists.find((c: { title: string }) => c.title === "Close up");
    expect(list.items).toHaveLength(1);
    expect((await mobileTaskPost(await req("carol", "/t", { action: "check", itemId: list.items[0].id, done: true }), { params: Promise.resolve({ id: list.id }) })).status).toBe(200);
    expect((await checklistsApi(await req("carol", "/c"))).status).toBe(403);
    expect((await checklistPost(await req("carol", "/c", { action: "stop" }), { params: Promise.resolve({ id }) })).status).toBe(404);
    expect((await checklistPost(await req("lead", "/c", { action: "stop" }), { params: Promise.resolve({ id }) })).status).toBe(200);
  });
});

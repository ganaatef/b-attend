/**
 * Manager screens of the staff app on synthetic data: only managers see them,
 * the inbox holds only requests in the manager's branch (never their own),
 * decisions keep the website's rules, and an out-of-scope file is a 404.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PrismaClient } from "@prisma/client";
import { GET as getProfile } from "@/app/api/mobile/profile/route";
import { GET as getDashboard } from "@/app/api/mobile/dashboard/route";
import { GET as getManager } from "@/app/api/mobile/manager/route";
import { GET as getInbox, POST as postInbox } from "@/app/api/mobile/manager/inbox/route";
import { GET as getPayroll } from "@/app/api/mobile/manager/payroll/route";
import { ensureSystemRoles } from "@/lib/auth/authorization";
import { GET as getEmployees } from "@/app/api/mobile/manager/employees/route";
import { GET as getEmployee } from "@/app/api/mobile/manager/employees/[id]/route";
import { createMobileSessionToken } from "@/lib/auth/session";
import { POST as login } from "@/app/api/mobile/auth/login/route";
import { hashPassword } from "@/lib/auth/password";
import { dayKeyFromYmd } from "@/lib/time/tenant-time";

const SECRET = "battend-test-secret-1234567890-abcdefgh";
const HASH = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const db = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
let companyId: string;
let planId: string | null = null;
const emp: Record<string, string> = {};
const token: Record<string, string> = {};
const req: Record<string, string> = {};

 
const call = (who: string, handler: (r: NextRequest, c: any) => Promise<Response>, path: string, body?: unknown, ctx?: unknown) =>
  (handler as (r: NextRequest, c?: unknown) => Promise<Response>)(new NextRequest(`http://localhost${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${token[who]}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), ctx);

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  const plan = await db.plan.findFirst({ where: { isActive: true } }) ?? await db.plan.create({ data: { slug: `m-${suffix}`, name: "M", priceMonthly: 0, maxBranches: 5, maxEmployees: 50, isActive: true } });
  if (plan.slug === `m-${suffix}`) planId = plan.id;
  companyId = (await db.tenant.create({ data: { name: "mgr", slug: `mgr-${suffix}`, ownerEmail: `o-${suffix}@mgr.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.subscription.create({ data: { tenantId: companyId, planId: plan.id, status: "ACTIVE", currentPeriodStart: new Date("2026-01-01"), currentPeriodEnd: new Date("2030-01-01") } });
  await db.companySettings.create({ data: { companyId, timezone: "Africa/Cairo", overtimeRequestMode: "MANUAL", overtimeApproverLevel: "BRANCH", overtimeRequestsFrom: new Date("2026-01-01") } });
  const branchA = (await db.branch.create({ data: { companyId, name: "A", code: `MA-${suffix}`, status: "ACTIVE" } })).id;
  const branchB = (await db.branch.create({ data: { companyId, name: "B", code: `MB-${suffix}`, status: "ACTIVE" } })).id;
  for (const [name, branchId, role] of [["boss", branchA, "EMPLOYEE"], ["cook", branchA, "EMPLOYEE"], ["waiter", branchB, "EMPLOYEE"]] as const) {
    const e = await db.employee.create({ data: { companyId, employeeCode: `${name}-${suffix}`, fullName: name, branchId, status: "ACTIVE", nationalId: "29001010101010" } });
    const u = await db.user.create({ data: { companyId, name, email: `${name}-${suffix}@mgr.test`, passwordHash: HASH, role, status: "ACTIVE", employeeId: e.id } });
    await db.employee.update({ where: { id: e.id }, data: { userId: u.id } });
    emp[name] = e.id;
    token[name] = await createMobileSessionToken({ sub: u.id, kind: "tenant", role, tenantId: companyId, name, email: `${name}-${suffix}@mgr.test` });
    if (name === "boss") {
      // A manager in the app is an employee login with a scoped role (like the website's custom roles).
      const role = await db.tenantRole.create({
        data: {
          companyId, code: `BRANCH_LEAD_${suffix.replaceAll("-", "_").toUpperCase()}`, name: "Branch lead", isSystem: false,
          permissions: { create: ["attendance.approve", "leave.approve", "employees.view", "schedules.manage"].map((permissionKey) => ({ companyId, permissionKey })) },
        },
      });
      await db.userRoleAssignment.create({ data: { companyId, userId: u.id, roleId: role.id, scopeType: "BRANCH", scopeId: branchA, scopeKey: branchA } });
    }
  }
  const ot = (employeeId: string, branchId: string, ymd: string) =>
    db.approvalRequest.create({ data: { companyId, employeeId, branchId, date: dayKeyFromYmd(ymd), type: "OVERTIME", status: "PENDING", proposedMinutes: 60, dedupeKey: `OT:${employeeId}:${ymd}` } });
  req.cookOt = (await ot(emp.cook, branchA, "2026-03-01")).id;
  req.waiterOt = (await ot(emp.waiter, branchB, "2026-03-01")).id;
  req.bossOt = (await ot(emp.boss, branchA, "2026-03-02")).id;
  const leaveType = await db.leaveType.create({ data: { companyId, name: "Annual", code: `AN-${suffix}`, annualAllowanceDays: 21 } });
  req.cookLeave = (await db.leaveRequest.create({ data: { companyId, employeeId: emp.cook, leaveTypeId: leaveType.id, startDate: dayKeyFromYmd("2026-04-01"), endDate: dayKeyFromYmd("2026-04-01"), daysCount: 1 } })).id;
});

afterAll(async () => {
  if (companyId) {
    for (const model of ["notification", "auditLog", "userRoleAssignment", "tenantRolePermission", "tenantRole", "approvalRequest", "leaveBalance", "leaveRequest", "leaveType", "attendanceDay", "schedule", "user", "employee", "branch", "companySettings"] as const) {
      await (db[model] as unknown as { deleteMany: (a: object) => Promise<unknown> }).deleteMany({ where: { companyId } });
    }
    await db.subscription.deleteMany({ where: { tenantId: companyId } });
    await db.tenant.delete({ where: { id: companyId } });
  }
  if (planId) await db.plan.delete({ where: { id: planId } });
  await db.$disconnect();
});

describe("staff app manager screens", () => {
  it("a plain employee is not a manager and cannot list employees", async () => {
    expect(await (await call("cook", getManager, "/api/mobile/manager")).json()).toMatchObject({ isManager: false });
    expect((await call("cook", getEmployees, "/api/mobile/manager/employees")).status).toBe(403);
  });

  it("the branch manager's inbox holds only their branch, never their own request", async () => {
    const summary = await (await call("boss", getManager, "/api/mobile/manager")).json();
    expect(summary.isManager).toBe(true);
    const { items } = await (await call("boss", getInbox, "/api/mobile/manager/inbox")).json();
    const ids = items.map((i: { id: string }) => i.id);
    expect(ids).toContain(req.cookOt);
    expect(ids).toContain(req.cookLeave);
    expect(ids).not.toContain(req.waiterOt);
    expect(ids).not.toContain(req.bossOt);
  });

  it("decides in scope, refuses out of scope and a rejection without reason", async () => {
    const out = await call("boss", postInbox, "/api/mobile/manager/inbox", { kind: "OVERTIME", id: req.waiterOt, decision: "APPROVE" });
    expect(out.status).toBe(403);
    const noReason = await call("boss", postInbox, "/api/mobile/manager/inbox", { kind: "OVERTIME", id: req.cookOt, decision: "REJECT" });
    expect(noReason.status).toBe(422);
    const ok = await call("boss", postInbox, "/api/mobile/manager/inbox", { kind: "OVERTIME", id: req.cookOt, decision: "APPROVE", minutes: 45 });
    expect(ok.status).toBe(200);
    expect((await db.approvalRequest.findUniqueOrThrow({ where: { id: req.cookOt } })).approvedMinutes).toBe(45);
    const twice = await call("boss", postInbox, "/api/mobile/manager/inbox", { kind: "OVERTIME", id: req.cookOt, decision: "APPROVE" });
    expect(twice.status).toBe(409);
    const own = await call("boss", postInbox, "/api/mobile/manager/inbox", { kind: "OVERTIME", id: req.bossOt, decision: "APPROVE" });
    expect(own.status).toBe(403);
  });

  it("approves leave from the app", async () => {
    const ok = await call("boss", postInbox, "/api/mobile/manager/inbox", { kind: "LEAVE", id: req.cookLeave, decision: "APPROVE" });
    expect(ok.status).toBe(200);
    expect((await db.leaveRequest.findUniqueOrThrow({ where: { id: req.cookLeave } })).status).toBe("APPROVED");
  });

  it("employee file: in branch yes, other branch 404", async () => {
    const list = await (await call("boss", getEmployees, "/api/mobile/manager/employees")).json();
    const names = list.employees.map((e: { name: string }) => e.name);
    expect(names).toContain("cook");
    expect(names).not.toContain("waiter");
    const file = await call("boss", getEmployee, `/api/mobile/manager/employees/${emp.cook}`, undefined, { params: Promise.resolve({ id: emp.cook }) });
    expect(file.status).toBe(200);
    const body = await file.json();
    expect(body.basic.name).toBe("cook");
    const other = await call("boss", getEmployee, `/api/mobile/manager/employees/${emp.waiter}`, undefined, { params: Promise.resolve({ id: emp.waiter }) });
    expect(other.status).toBe(404);
  });

  it("a legacy branch manager linked to an employee record signs in and manages only their branch", async () => {
    const password = `QA-${suffix}`;
    const branchB = (await db.employee.findUniqueOrThrow({ where: { id: emp.waiter } })).branchId!;
    const e = await db.employee.create({ data: { companyId, employeeCode: `old-${suffix}`, fullName: "old manager", branchId: branchB, status: "ACTIVE" } });
    const u = await db.user.create({ data: { companyId, name: "old manager", email: `old-${suffix}@mgr.test`, passwordHash: await hashPassword(password), role: "BRANCH_MANAGER", status: "ACTIVE", employeeId: e.id } });
    await db.employee.update({ where: { id: e.id }, data: { userId: u.id } });
    await db.branch.update({ where: { id: branchB }, data: { managerId: u.id } });
    const res = await login(new NextRequest("http://localhost/api/mobile/auth/login", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "10.9.9.9" }, body: JSON.stringify({ email: `old-${suffix}@mgr.test`, password }) }));
    expect(res.status).toBe(200);
    token.old = (await res.json()).token;
    const summary = await (await call("old", getManager, "/api/mobile/manager")).json();
    expect(summary.isManager).toBe(true);
    const { items } = await (await call("old", getInbox, "/api/mobile/manager/inbox")).json();
    const ids = items.map((i: { id: string }) => i.id);
    expect(ids).toContain(req.waiterOt);
    expect(ids).not.toContain(req.bossOt);
  });

  it("HR and owner logins with no employee record manage their team; a branch manager with no branch gets in without a team", async () => {
    const password = `QA-${suffix}-2`;
    for (const role of ["BRANCH_MANAGER", "HR_ADMIN", "COMPANY_OWNER"] as const) {
      const email = `${role.toLowerCase()}-${suffix}@mgr.test`;
      await db.user.create({ data: { companyId, name: role, email, passwordHash: await hashPassword(password), role, status: "ACTIVE" } });
      const res = await login(new NextRequest("http://localhost/api/mobile/auth/login", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "10.9.9.8" }, body: JSON.stringify({ email, password }) }));
      expect(res.status, role).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({ managerOnly: true, employee: { id: null, name: role } });
      token[role] = body.token;
      const summary = await (await call(role, getManager, "/api/mobile/manager")).json();
      if (role === "BRANCH_MANAGER") {
        expect(summary).toMatchObject({ isManager: false, pending: 0 });
        expect((await call(role, getEmployees, "/api/mobile/manager/employees")).status).toBe(403);
        expect((await (await call(role, getInbox, "/api/mobile/manager/inbox")).json()).items ?? []).toEqual([]);
        expect((await call(role, getPayroll, "/api/mobile/manager/payroll")).status).toBe(403);
        expect((await call(role, getProfile, "/api/mobile/profile")).status).toBe(200);
        continue;
      }
      expect(summary.isManager).toBe(true);
      const { items } = await (await call(role, getInbox, "/api/mobile/manager/inbox")).json();
      expect(items.length).toBeGreaterThan(0);
      // Their own profile works; clocking in and the "my" pages do not exist for them.
      const profile = await (await call(role, getProfile, "/api/mobile/profile")).json();
      expect(profile.profile).toMatchObject({ name: role, email });
      expect((await call(role, getDashboard, "/api/mobile/dashboard")).status).toBe(401);
    }
  });

  it("every other role signs in too: an accountant sees payroll, a role with no team screens still gets its account", async () => {
    const password = `QA-${suffix}-3`;
    const run = await db.payrollRun.create({ data: { companyId, year: 2026, month: 3, status: "APPROVED", lines: { create: [{ companyId, employeeId: emp.cook, baseSalary: 9000, grossDeductions: 500, netAmount: 8500 }] } } });
    const roles = await ensureSystemRoles(companyId);
    const custom = await db.tenantRole.create({ data: { companyId, code: `VIEWER_${suffix.replaceAll("-", "_").toUpperCase()}`, name: "Viewer", isSystem: false, permissions: { create: [{ companyId, permissionKey: "company.view" }] } } });
    for (const [who, roleId] of [["accountant", roles.find((r) => r.code === "ACCOUNTANT")!.id], ["viewer", custom.id]] as const) {
      const email = `${who}-${suffix}@mgr.test`;
      const u = await db.user.create({ data: { companyId, name: who, email, passwordHash: await hashPassword(password), role: "EMPLOYEE", status: "ACTIVE" } });
      await db.userRoleAssignment.create({ data: { companyId, userId: u.id, roleId, scopeType: "TENANT", scopeKey: "*" } });
      const res = await login(new NextRequest("http://localhost/api/mobile/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) }));
      expect(res.status, who).toBe(200);
      token[who] = (await res.json()).token;
    }
    const can = (await (await call("accountant", getManager, "/api/mobile/manager")).json()).can;
    expect(can).toMatchObject({ payroll: true, advances: true, today: true, leave: false, overtime: false, penalties: false });
    expect((await (await call("accountant", getPayroll, "/api/mobile/manager/payroll")).json()).runs).toEqual([{ id: run.id, month: "2026-03", status: "APPROVED", employees: 1, net: 8500 }]);
    expect((await (await call("accountant", getPayroll, `/api/mobile/manager/payroll?id=${run.id}`)).json()).lines).toMatchObject([{ name: "cook", base: 9000, deductions: 500, net: 8500 }]);
    expect((await (await call("viewer", getManager, "/api/mobile/manager")).json()).isManager).toBe(false);
    // A branch lead and a plain employee never see salaries.
    for (const who of ["viewer", "boss", "cook"]) expect((await call(who, getPayroll, "/api/mobile/manager/payroll")).status, who).toBe(403);
    await db.payrollRun.delete({ where: { id: run.id } });
  });
});

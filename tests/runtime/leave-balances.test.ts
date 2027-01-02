/**
 * Runtime tests — default leave types and leave balances against a real
 * database: a company created from a lead starts with the Egyptian leave
 * types; an employee asks for annual leave through the TeamLano mobile
 * route; HR approves it on the web; the balance moves pending → used.
 *
 * Requires DATABASE_URL pointing to a throwaway test database with all
 * migrations applied.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";
import ExcelJS from "exceljs";
import { NextRequest } from "next/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { cookies } from "next/headers";
import { GET as getMobileRequests, POST as postMobileRequest } from "@/app/api/mobile/requests/route";
import { GET as exportLeaves } from "@/app/api/tenant/hr/leaves/excel/route";
import { GET as exportHr } from "@/app/api/tenant/hr/reports/excel/route";
import { approveLeaveRequestAction, rejectLeaveRequestAction } from "@/app/(tenant)/hr/actions";
import { createMobileSessionToken } from "@/lib/auth/session";
import { createLeaveRequest } from "@/lib/hr/leave-requests";
import { approveLeaveRequest, rejectLeaveRequest } from "@/lib/hr/leave-decisions";
import { ensureDefaultLeaveTypes } from "@/lib/hr/leave-balances";
import { provisionCompanyFromLead } from "@/lib/onboarding/provision-company";

const SECRET = "battend-test-secret-1234567890-abcdefgh";
const PASSWORD_HASH_FIXTURE = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const db = new PrismaClient();
const unique = Date.now();
const mail = (name: string) => `${name}-${unique}@leave-balance.test`;
// A year with no other test data, so balances start clean.
const NEXT_YEAR = new Date().getUTCFullYear() + 1;

let platformAdminId: string;
let createdTrialPlanId: string | null = null;
let tenantId: string;
let bareTenantId: string;
let ownerUserId: string;
let employeeUserId: string;
let employeeId: string;
let mobileToken: string;
const leadIds: string[] = [];

async function asWebUser(payload: Record<string, unknown>) {
  const value = await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(SECRET));
  vi.mocked(cookies).mockResolvedValue({
    get: vi.fn((name: string) => (name === "battend_session" ? { name, value } : undefined)),
    set: vi.fn(),
    delete: vi.fn(),
  } as any);
}

const asOwner = () => asWebUser({ kind: "tenant", role: "COMPANY_OWNER", tenantId, sub: ownerUserId, name: "Owner", email: mail("owner") });

function mobileRequest(method: "GET" | "POST", body?: unknown) {
  return new NextRequest("http://localhost/api/mobile/requests", {
    method,
    headers: { authorization: `Bearer ${mobileToken}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function annualBalance(year: number) {
  const annual = await db.leaveType.findUniqueOrThrow({ where: { companyId_code: { companyId: tenantId, code: "ANNUAL" } } });
  return db.leaveBalance.findUnique({
    where: { companyId_employeeId_leaveTypeId_year: { companyId: tenantId, employeeId, leaveTypeId: annual.id, year } },
  });
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  platformAdminId = (await db.platformUser.create({
    data: { email: mail("sales"), passwordHash: PASSWORD_HASH_FIXTURE, name: "Sales", role: "SALES_ADMIN", status: "ACTIVE" },
  })).id;
  if (!(await db.plan.findUnique({ where: { slug: "trial" } }))) {
    createdTrialPlanId = (await db.plan.create({
      data: { slug: "trial", name: "Trial", priceMonthly: 0, maxBranches: 1, maxEmployees: 10, isTrial: true, isActive: true },
    })).id;
  }

  const lead = await db.lead.create({
    data: { name: "Leave Owner", company: "Koshary Corner", phone: "+201001112299", email: mail("lead"), employeesCount: 8, branchesCount: 1, city: "Cairo", sourcePage: "SIGNUP" },
  });
  leadIds.push(lead.id);
  const provisioned = await provisionCompanyFromLead({
    leadId: lead.id,
    companyName: "Koshary Corner",
    ownerName: "Leave Owner",
    ownerEmail: mail("owner"),
    ownerPhone: "+201001112299",
    businessType: "RESTAURANT",
    city: "Cairo",
    employeesCount: 8,
    branchesCount: 1,
    billing: { mode: "TRIAL" },
    actor: { id: platformAdminId, email: mail("sales") },
  });
  if (!provisioned.ok) throw new Error(`provisioning failed: ${provisioned.code}`);
  tenantId = provisioned.tenantId;

  ownerUserId = (await db.user.create({
    data: { companyId: tenantId, email: mail("owner"), passwordHash: PASSWORD_HASH_FIXTURE, name: "Leave Owner", role: "COMPANY_OWNER", status: "ACTIVE" },
  })).id;
  const employee = await db.employee.create({
    data: { companyId: tenantId, employeeCode: "KC001", fullName: "Hassan Cook", status: "ACTIVE" },
  });
  employeeId = employee.id;
  employeeUserId = (await db.user.create({
    data: { companyId: tenantId, email: mail("staff"), passwordHash: PASSWORD_HASH_FIXTURE, name: "Hassan Cook", role: "EMPLOYEE", status: "ACTIVE", employeeId },
  })).id;
  await db.employee.update({ where: { id: employeeId }, data: { userId: employeeUserId } });
  mobileToken = await createMobileSessionToken({ sub: employeeUserId, kind: "tenant", role: "EMPLOYEE", tenantId, name: "Hassan Cook", email: mail("staff") });

  bareTenantId = (await db.tenant.create({
    data: { name: "Older Company", slug: `older-company-${unique}`, ownerEmail: mail("older"), ownerName: "Older", ownerPhone: "+201001112298", status: "ACTIVE" },
  })).id;
});

afterAll(async () => {
  const tenants = [tenantId, bareTenantId].filter(Boolean);
  await db.attendanceDay.deleteMany({ where: { companyId: { in: tenants } } });
  await db.leaveRequest.deleteMany({ where: { companyId: { in: tenants } } });
  await db.leaveBalance.deleteMany({ where: { companyId: { in: tenants } } });
  await db.leaveType.deleteMany({ where: { companyId: { in: tenants } } });
  await db.auditLog.deleteMany({ where: { companyId: { in: tenants } } });
  await db.userInvitationRole.deleteMany({ where: { companyId: { in: tenants } } });
  await db.userInvitation.deleteMany({ where: { companyId: { in: tenants } } });
  await db.userRoleAssignment.deleteMany({ where: { companyId: { in: tenants } } });
  await db.tenantRolePermission.deleteMany({ where: { companyId: { in: tenants } } });
  await db.tenantRole.deleteMany({ where: { companyId: { in: tenants } } });
  await db.user.deleteMany({ where: { companyId: { in: tenants } } });
  await db.employee.deleteMany({ where: { companyId: { in: tenants } } });
  await db.invoice.deleteMany({ where: { tenantId: { in: tenants } } });
  await db.subscription.deleteMany({ where: { tenantId: { in: tenants } } });
  await db.lead.deleteMany({ where: { id: { in: leadIds } } });
  await db.tenant.deleteMany({ where: { id: { in: tenants } } });
  if (createdTrialPlanId) await db.plan.deleteMany({ where: { id: createdTrialPlanId } });
  await db.platformAuditLog.deleteMany({ where: { actorId: platformAdminId } });
  await db.platformUser.deleteMany({ where: { id: platformAdminId } });
  await db.$disconnect();
});

describe("default leave types", () => {
  it("a company created from a lead starts with the Egyptian leave types", async () => {
    const types = await db.leaveType.findMany({ where: { companyId: tenantId }, orderBy: { code: "asc" } });
    expect(types.map((t) => [t.code, t.paid, t.annualAllowanceDays])).toEqual([
      ["ANNUAL", true, 21],
      ["CASUAL", true, 6],
      ["SICK", true, 0],
      ["UNPAID", false, 0],
    ]);
  });

  it("an older company with no leave types gets them once, and only once", async () => {
    expect(await db.leaveType.count({ where: { companyId: bareTenantId } })).toBe(0);
    expect(await ensureDefaultLeaveTypes(bareTenantId)).toBe(4);
    expect(await ensureDefaultLeaveTypes(bareTenantId)).toBe(0);
    expect(await db.leaveType.count({ where: { companyId: bareTenantId } })).toBe(4);
  });
});

describe("annual leave from the mobile app, approved on the web", () => {
  it("lists the leave types with Arabic names and this year's capped balances", async () => {
    const response = await getMobileRequests(mobileRequest("GET"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.leaveTypes.map((t: { code: string }) => t.code).sort()).toEqual(["ANNUAL", "CASUAL", "SICK", "UNPAID"]);
    expect(body.leaveTypes.find((t: { code: string }) => t.code === "ANNUAL").nameAr).toBe("إجازة سنوية");
    // Only capped types (annual, casual) get a balance row.
    const balances = Object.fromEntries(body.balances.map((b: { leaveType: { code: string }; remaining: number; total: number }) => [b.leaveType.code, [b.remaining, b.total]]));
    expect(balances).toEqual({ ANNUAL: [21, 21], CASUAL: [6, 6] });
  });

  it("a request counts as pending, and HR approval moves it to used", async () => {
    const annual = await db.leaveType.findUniqueOrThrow({ where: { companyId_code: { companyId: tenantId, code: "ANNUAL" } } });
    const created = await postMobileRequest(mobileRequest("POST", {
      leaveTypeId: annual.id, startDate: `${NEXT_YEAR}-03-08`, endDate: `${NEXT_YEAR}-03-10`, reason: "Family visit in Aswan",
    }));
    expect(created.status).toBe(201);
    const leave = await created.json();
    expect(leave).toMatchObject({ daysCount: 3, status: "PENDING" });
    // Stored as day keys: UTC midnight of the tenant's calendar dates.
    const stored = await db.leaveRequest.findUniqueOrThrow({ where: { id: leave.id } });
    expect(stored.startDate.toISOString()).toBe(`${NEXT_YEAR}-03-08T00:00:00.000Z`);
    expect(stored.endDate.toISOString()).toBe(`${NEXT_YEAR}-03-10T00:00:00.000Z`);

    expect(await annualBalance(NEXT_YEAR)).toMatchObject({ openingBalance: 21, accrued: 0, used: 0, pending: 3, remaining: 21 });

    await asOwner();
    expect(await approveLeaveRequestAction(leave.id)).toEqual({ ok: true });
    expect(await annualBalance(NEXT_YEAR)).toMatchObject({ used: 3, pending: 0, remaining: 18 });
    const days = await db.attendanceDay.findMany({ where: { companyId: tenantId, employeeId, status: "LEAVE" }, orderBy: { date: "asc" } });
    expect(days.map((d) => d.date.toISOString().slice(0, 10))).toEqual([`${NEXT_YEAR}-03-08`, `${NEXT_YEAR}-03-09`, `${NEXT_YEAR}-03-10`]);

    // Approving twice does not count the days twice.
    expect((await approveLeaveRequestAction(leave.id)).ok).toBe(false);
    expect(await annualBalance(NEXT_YEAR)).toMatchObject({ used: 3, pending: 0, remaining: 18 });
  });

  it("refuses more annual leave than is left, and releases pending days on rejection", async () => {
    const annual = await db.leaveType.findUniqueOrThrow({ where: { companyId_code: { companyId: tenantId, code: "ANNUAL" } } });
    const tooLong = await postMobileRequest(mobileRequest("POST", { leaveTypeId: annual.id, startDate: `${NEXT_YEAR}-06-01`, endDate: `${NEXT_YEAR}-06-19` }));
    expect(tooLong.status).toBe(422);
    expect((await tooLong.json()).error).toBe("INSUFFICIENT_LEAVE_BALANCE");

    const overlapping = await postMobileRequest(mobileRequest("POST", { leaveTypeId: annual.id, startDate: `${NEXT_YEAR}-03-10`, endDate: `${NEXT_YEAR}-03-11` }));
    expect(overlapping.status).toBe(409);

    const fits = await postMobileRequest(mobileRequest("POST", { leaveTypeId: annual.id, startDate: `${NEXT_YEAR}-06-01`, endDate: `${NEXT_YEAR}-06-02` }));
    expect(fits.status).toBe(201);
    expect(await annualBalance(NEXT_YEAR)).toMatchObject({ used: 3, pending: 2, remaining: 18 });

    await asOwner();
    expect(await rejectLeaveRequestAction((await fits.json()).id, "Busy season")).toEqual({ ok: true });
    expect(await annualBalance(NEXT_YEAR)).toMatchObject({ used: 3, pending: 0, remaining: 18 });
  });

  it("sick leave has no fixed cap and no balance row", async () => {
    const sick = await db.leaveType.findUniqueOrThrow({ where: { companyId_code: { companyId: tenantId, code: "SICK" } } });
    // Sick leave needs the medical certificate (here a minimal PDF).
    const form = new FormData();
    form.set("leaveTypeId", sick.id);
    form.set("startDate", `${NEXT_YEAR}-09-01`);
    form.set("endDate", `${NEXT_YEAR}-09-30`);
    form.set("document", new File([new TextEncoder().encode("%PDF-1.4\n%%EOF\n")], "certificate.pdf", { type: "application/pdf" }));
    const response = await postMobileRequest(new NextRequest("http://localhost/api/mobile/requests", { method: "POST", headers: { authorization: `Bearer ${mobileToken}` }, body: form }));
    expect(response.status).toBe(201);
    expect((await response.json()).status).toBe("PENDING");
    expect(await db.leaveBalance.count({ where: { companyId: tenantId, leaveTypeId: sick.id } })).toBe(0);
  });
});

describe("leave mutation concurrency (disposable DB only)", () => {
  const year = NEXT_YEAR + 2;
  const actor = () => ({ tenantId, userId: ownerUserId, role: "COMPANY_OWNER", email: mail("owner") });
  const make = (leaveTypeId: string, startYmd: string, endYmd: string) => createLeaveRequest({
    companyId: tenantId, employeeId, leaveTypeId, startYmd, endYmd, requestedById: employeeUserId,
  });

  it("serializes overlapping requests across different leave types", async () => {
    const types = await db.leaveType.findMany({ where: { companyId: tenantId, code: { in: ["ANNUAL", "UNPAID"] } } });
    const result = await Promise.all(types.map(t => make(t.id, `${year}-02-01`, `${year}-02-02`)));
    expect(result.filter(r => r.ok)).toHaveLength(1);
    expect(result.filter(r => !r.ok).map(r => !r.ok && r.code)).toEqual(["OVERLAPPING_LEAVE_REQUEST"]);
    const winner = result.find(r => r.ok);
    if (!winner?.ok) throw new Error("expected one leave to succeed");
    expect((await rejectLeaveRequest(actor(), winner.request.id)).ok).toBe(true);
  });

  it("cannot reserve more days than the remaining allowance concurrently", async () => {
    const annual = await db.leaveType.findUniqueOrThrow({ where: { companyId_code: { companyId: tenantId, code: "ANNUAL" } } });
    const result = await Promise.all([
      make(annual.id, `${year}-03-01`, `${year}-03-13`),
      make(annual.id, `${year}-06-01`, `${year}-06-13`),
    ]);
    expect(result.filter(r => r.ok)).toHaveLength(1);
    expect(result.filter(r => !r.ok).map(r => !r.ok && r.code)).toEqual(["INSUFFICIENT_LEAVE_BALANCE"]);
    expect(await annualBalance(year)).toMatchObject({ used: 0, pending: 13, remaining: 21 });
    const winner = result.find(r => r.ok);
    if (!winner?.ok) throw new Error("expected one leave to succeed");
    const rejected = await Promise.all([rejectLeaveRequest(actor(), winner.request.id), rejectLeaveRequest(actor(), winner.request.id)]);
    expect(rejected.filter(r => r.ok)).toHaveLength(1);
    expect(await annualBalance(year)).toMatchObject({ used: 0, pending: 0, remaining: 21 });
  });

  it("does not overdraw on concurrent approvals of historically over-reserved requests", async () => {
    const annual = await db.leaveType.findUniqueOrThrow({ where: { companyId_code: { companyId: tenantId, code: "ANNUAL" } } });
    const fixtures = await Promise.all(["07", "08"].map(month => db.leaveRequest.create({ data: {
      companyId: tenantId, employeeId, leaveTypeId: annual.id, startDate: new Date(`${year}-${month}-01T00:00:00Z`),
      endDate: new Date(`${year}-${month}-13T00:00:00Z`), daysCount: 13, status: "PENDING", requestedById: employeeUserId,
    } })));
    await db.leaveBalance.update({ where: { companyId_employeeId_leaveTypeId_year: { companyId: tenantId, employeeId, leaveTypeId: annual.id, year } }, data: { pending: 26 } });
    const results = await Promise.all(fixtures.map(r => approveLeaveRequest(actor(), r.id)));
    expect(results.filter(r => r.ok)).toHaveLength(1);
    expect(results.filter(r => !r.ok)).toEqual([{ ok: false, error: "Not enough leave balance" }]);
    expect(await annualBalance(year)).toMatchObject({ used: 13, pending: 13, remaining: 8 });
  });
});

describe("leave consistency and scoped HR downloads", () => {
  it("materializes auto-approved leave and does not overwrite a worked day automatically", async () => {
    const lt = await db.leaveType.create({ data: { companyId: tenantId, code: "QA_AUTO", name: "QA auto leave", paid: true, requiresApproval: false, annualAllowanceDays: 3 } });
    const year = NEXT_YEAR + 4;
    const first = await createLeaveRequest({ companyId: tenantId, employeeId, leaveTypeId: lt.id, startYmd: `${year}-02-01`, endYmd: `${year}-02-01`, requestedById: employeeUserId });
    expect(first).toMatchObject({ ok: true, request: { status: "APPROVED" } });
    expect(await db.attendanceDay.findFirst({ where: { companyId: tenantId, employeeId, date: new Date(`${year}-02-01T00:00Z`) } })).toMatchObject({ status: "LEAVE" });
    expect(await db.leaveBalance.findFirst({ where: { employeeId, leaveTypeId: lt.id, year } })).toMatchObject({ used: 1, pending: 0, remaining: 2 });
    // Worked-day protection applies only to days that have already occurred.
    // Keep the fixture in the previous calendar year, regardless of when CI runs.
    const workedYmd = `${NEXT_YEAR - 2}-02-11`;
    const date = new Date(`${workedYmd}T00:00:00Z`);
    const actualClockIn = new Date(`${workedYmd}T07:00:00Z`);
    await db.attendanceDay.upsert({ where: { companyId_employeeId_date: { companyId: tenantId, employeeId, date } }, create: { companyId: tenantId, employeeId, date, status: "NO_SCHEDULE", actualClockIn }, update: { status: "NO_SCHEDULE", actualClockIn } });
    const worked = await createLeaveRequest({ companyId: tenantId, employeeId, leaveTypeId: lt.id, startYmd: workedYmd, endYmd: workedYmd, requestedById: employeeUserId });
    expect(worked).toMatchObject({ ok: true, request: { status: "PENDING" } });
    expect(await db.attendanceDay.findFirst({ where: { companyId: tenantId, employeeId, date } })).toMatchObject({ status: "NO_SCHEDULE" });
    if (!worked.ok) throw new Error("Fixture failed");
    const self = { tenantId, userId: employeeUserId, role: "HR_ADMIN", email: mail("staff") };
    expect(await approveLeaveRequest(self, worked.request.id, { workedConfirmed: true })).toEqual({ ok: false, error: "You cannot decide your own leave request" });
    expect(await rejectLeaveRequest(self, worked.request.id)).toEqual({ ok: false, error: "You cannot decide your own leave request" });
    // Resolve this test's prior-year pending request before the unrelated
    // opening-balance review test creates its own prior-year fixture.
    const owner = { tenantId, userId: ownerUserId, role: "COMPANY_OWNER", email: mail("owner") };
    expect(await rejectLeaveRequest(owner, worked.request.id)).toEqual({ ok: true, employeeId });
    expect(await db.leaveRequest.findUniqueOrThrow({ where: { id: worked.request.id } })).toMatchObject({ status: "REJECTED" });
    expect(await db.attendanceDay.findFirst({ where: { companyId: tenantId, employeeId, date } })).toMatchObject({ status: "NO_SCHEDULE" });
  });

  it("scopes leave and general HR workbooks to the manager's branch, and denies an unassigned manager", async () => {
    const manager = await db.user.create({ data: { companyId: tenantId, email: mail("scope-manager"), passwordHash: "QA", role: "BRANCH_MANAGER", name: "QA manager", status: "ACTIVE" } });
    const branch = await db.branch.create({ data: { companyId: tenantId, code: "QA_VISIBLE", name: "QA visible branch", managerId: manager.id } });
    const other = await db.branch.create({ data: { companyId: tenantId, code: "QA_HIDDEN", name: "QA hidden branch" } });
    await db.employee.update({ where: { id: employeeId }, data: { branchId: branch.id } });
    const hidden = await db.employee.create({ data: { companyId: tenantId, branchId: other.id, fullName: "QA_SECRET_OTHER_BRANCH", employeeCode: "QA-HIDDEN-EMP", status: "ACTIVE" } });
    const type = await db.leaveType.findUniqueOrThrow({ where: { companyId_code: { companyId: tenantId, code: "ANNUAL" } } });
    const made = await createLeaveRequest({ companyId: tenantId, employeeId: hidden.id, leaveTypeId: type.id, startYmd: `${NEXT_YEAR}-11-01`, endYmd: `${NEXT_YEAR}-11-01`, requestedById: null });
    expect(made.ok).toBe(true);
    await asWebUser({ kind: "tenant", role: "BRANCH_MANAGER", tenantId, sub: manager.id, name: manager.name, email: manager.email });
    const req = (path: string) => new NextRequest("http://localhost" + path);
    for (const response of [await exportLeaves(req("/api/tenant/hr/leaves/excel")), await exportHr(req("/api/tenant/hr/reports/excel?type=all"))]) {
      expect(response.status).toBe(200);
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(Buffer.from(await response.arrayBuffer()) as any);
      const sheets = JSON.stringify(book.worksheets.map(s => s.getSheetValues()));
      expect(sheets).toContain("Hassan Cook");
      expect(sheets).not.toContain("QA_SECRET_OTHER_BRANCH");
      expect(sheets).not.toContain("QA hidden branch");
    }
    await db.branch.update({ where: { id: branch.id }, data: { managerId: null } });
    expect((await exportLeaves(req("/api/tenant/hr/leaves/excel"))).status).toBe(403);
    expect((await exportHr(req("/api/tenant/hr/reports/excel?type=all"))).status).toBe(403);
  });
});


describe("reviewed leave opening-balance import", () => {
  it("rejects stale, prior-year and payroll-busy imports; preserves used/pending and audit atomically", async () => {
    const { previewBalances, commitBalances } = await import("@/lib/imports/opening-balances");
    const { tryPayrollTransitionLock } = await import("@/lib/hr/payroll-guard");
    const { tenantToday } = await import("@/lib/time/tenant-time");
    const year = Number(tenantToday("Africa/Cairo").ymd.slice(0, 4));
    const lt = await db.leaveType.findUniqueOrThrow({ where: { companyId_code: { companyId: tenantId, code: "ANNUAL" } } });
    const key = (y: number) => ({ companyId_employeeId_leaveTypeId_year: { companyId: tenantId, employeeId, leaveTypeId: lt.id, year: y } });
    const seed = (y: number, remaining: number) => db.leaveBalance.upsert({ where: key(y), create: { companyId: tenantId, employeeId, leaveTypeId: lt.id, year: y, openingBalance: remaining + 2, remaining, used: 2 }, update: { openingBalance: remaining + 2, remaining, used: 2, pending: 0, accrued: 0 } });
    await seed(year - 1, 4);
    await seed(year, 19);
    const preview = (value: number) => previewBalances(tenantId, "leave", Buffer.from(`Employee code,Leave type,Days left\nKC001,ANNUAL,${value}\n`));
    const review = (p: Awaited<ReturnType<typeof preview>>, y = year) => ({ year: y, revision: p.revision!, priorPending: p.priorPending!, actorEmail: mail("owner") });
    await db.leaveRequest.create({ data: { companyId: tenantId, employeeId, leaveTypeId: lt.id, startDate: new Date(`${year - 1}-12-31T00:00:00Z`), endDate: new Date(`${year}-01-01T00:00:00Z`), daysCount: 2, status: "PENDING", requestedById: employeeUserId } });
    const before = await preview(10);
    expect(before).toMatchObject({ ok: true, year, priorPending: 1, rows: [{ extra: 19, value: 10 }] });
    // A request can reserve days without changing remaining; it must still invalidate the review.
    await db.leaveBalance.update({ where: key(year), data: { pending: 3 } });
    await expect(commitBalances(tenantId, "leave", before.rows, ownerUserId, review(before))).rejects.toThrow("LEAVE_PREVIEW_CHANGED");
    const pending = await preview(2);
    await expect(commitBalances(tenantId, "leave", pending.rows, ownerUserId, review(pending))).rejects.toThrow("LEAVE_PENDING_BALANCE");
    const current = await preview(10);
    const { importDataAction } = await import("@/app/(tenant)/hr/import/actions");
    const upload = (revision?: string) => {
      const form = new FormData(); form.set("kind", "leave"); form.set("file", new File(["Employee code,Leave type,Days left\nKC001,ANNUAL,10\n"], "leave.csv")); form.set("save", "1");
      if (revision) form.set("leaveRevision", revision);
      return form;
    };
    await asOwner();
    expect(await importDataAction(upload(before.revision))).toEqual({ step: "error", error: "LEAVE_PREVIEW_CHANGED" });
    await asWebUser({ kind: "tenant", role: "EMPLOYEE", tenantId, sub: employeeUserId, name: "Employee", email: mail("staff") });
    expect(await importDataAction(upload(current.revision))).toEqual({ step: "error", error: "UNAUTHORIZED" });
    await expect(commitBalances(tenantId, "leave", current.rows, ownerUserId, review(current, year - 1))).rejects.toThrow("LEAVE_PREVIEW_CHANGED");
    await db.$transaction(async (tx) => {
      expect(await tryPayrollTransitionLock(tx, tenantId)).toBe(true);
      await expect(commitBalances(tenantId, "leave", current.rows, ownerUserId, review(current))).rejects.toThrow("PAYROLL_BUSY");
    });
    expect(await db.leaveBalance.findUniqueOrThrow({ where: key(year) })).toMatchObject({ remaining: 19, used: 2, pending: 3 });
    expect(await db.auditLog.count({ where: { companyId: tenantId, action: "LEAVE_BALANCES_IMPORTED" } })).toBe(0);
    await expect(commitBalances(tenantId, "leave", current.rows, ownerUserId, review(current))).resolves.toBe(1);
    expect(await db.leaveBalance.findUniqueOrThrow({ where: key(year) })).toMatchObject({ remaining: 10, openingBalance: 12, used: 2, pending: 3 });
    expect(await db.leaveBalance.findUniqueOrThrow({ where: key(year - 1) })).toMatchObject({ remaining: 4, used: 2 });
    const audit = await db.auditLog.findFirstOrThrow({ where: { companyId: tenantId, action: "LEAVE_BALANCES_IMPORTED" } });
    expect(JSON.parse(audit.afterData!)).toMatchObject({ year, rows: [{ employeeId, before: 19, after: 10, used: 2, pending: 3 }] });
    await expect(commitBalances(tenantId, "leave", current.rows, ownerUserId, review(current))).rejects.toThrow("LEAVE_PREVIEW_CHANGED");
    expect(await db.auditLog.count({ where: { companyId: tenantId, action: "LEAVE_BALANCES_IMPORTED" } })).toBe(1);
  });
});

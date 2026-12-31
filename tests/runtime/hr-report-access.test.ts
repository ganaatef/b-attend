import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";
import ExcelJS from "exceljs";
import { NextRequest } from "next/server";
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { cookies } from "next/headers";
import { GET } from "@/app/api/tenant/hr/reports/excel/route";
import { resolveHrReportAccess } from "@/lib/hr/report-access";
import { getHrReportCounts } from "@/lib/hr/report-counts";

const db = new PrismaClient();
const SECRET = "hr-report-scope-fixture-secret-2026-not-production";
const unique = Date.now();
const mail = (name: string) => `${name}-${unique}@hr-report.test`;
const companies: string[] = [];
let companyId: string, otherTenant: string, owner: string, branchManager: string, scoped: string, limited: string;
let branchA: string, branchB: string, deptA: string, deptB: string;
let trialPlan: string, growthPlan: string;
const createdPlanIds: string[] = [];
const actor = (userId: string, legacyRole: string) => ({ companyId, userId, legacyRole });

async function signIn(sub: string, role: string, tenantId = companyId) {
  const token = await new SignJWT({ sub, role, tenantId, kind: "tenant", name: "Report QA", email: mail("actor") })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(SECRET));
  vi.mocked(cookies).mockResolvedValue({ get: vi.fn((name: string) => name === "battend_session" ? { name, value: token } : undefined), set: vi.fn(), delete: vi.fn() } as any);
}
const req = (type: string) => new NextRequest(`http://localhost/api/tenant/hr/reports/excel?type=${type}`);
async function readBook(type: string) {
  const res = await GET(req(type));
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toContain("no-store");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(Buffer.from(await res.arrayBuffer()) as any);
  return { book, content: JSON.stringify(book.worksheets.map(w => w.getSheetValues())) };
}
async function plan(slug: string) {
  const old = await db.plan.findUnique({ where: { slug } });
  if (old) return old.id;
  const created = await db.plan.create({ data: { slug, name: slug, priceMonthly: 0, maxBranches: 10, maxEmployees: 100, isTrial: slug === "trial", isActive: true } });
  createdPlanIds.push(created.id);
  return created.id;
}
async function tenant(name: string) {
  const t = await db.tenant.create({ data: { name, slug: `${name.toLowerCase().replaceAll(" ", "-")}-${unique}`, ownerEmail: mail(name), ownerName: name, ownerPhone: "+201000000099", status: "ACTIVE", subscription: { create: { planId: trialPlan, status: "TRIALING", trialEndsAt: new Date(Date.now() + 86400000) } } } });
  companies.push(t.id); return t.id;
}
async function user(name: string, role: "COMPANY_OWNER" | "BRANCH_MANAGER" | "EMPLOYEE") {
  return (await db.user.create({ data: { companyId, name, email: mail(name), passwordHash: "synthetic-not-login", status: "ACTIVE", role } })).id;
}
async function grant(userId: string, key: string, scopeType: "TENANT" | "BRANCH" | "DEPARTMENT", scopeId?: string) {
  const role = await db.tenantRole.create({ data: { companyId, code: `QA_${key}_${userId}_${scopeType}`, name: key, permissions: { create: { companyId, permissionKey: key } } } });
  return db.userRoleAssignment.create({ data: { companyId, userId, roleId: role.id, scopeType, scopeId, scopeKey: scopeId ?? "*" } });
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  trialPlan = await plan("trial");
  growthPlan = await plan("growth");
  companyId = await tenant("ReportQA");
  otherTenant = await tenant("OtherQA");
  owner = await user("Owner", "COMPANY_OWNER");
  branchManager = await user("Branch", "BRANCH_MANAGER");
  scoped = await user("Scoped", "EMPLOYEE");
  limited = await user("Limited", "EMPLOYEE");
  branchA = (await db.branch.create({ data: { companyId, name: "Branch A", code: "QA-A", managerId: branchManager } })).id;
  branchB = (await db.branch.create({ data: { companyId, name: "Branch B", code: "QA-B" } })).id;
  deptA = (await db.department.create({ data: { companyId, name: "Dept A" } })).id;
  deptB = (await db.department.create({ data: { companyId, name: "Dept B" } })).id;
  const employee = async (name: string, cid: string, branchId?: string, departmentId?: string) => {
    const e = await db.employee.create({ data: { companyId: cid, fullName: name, employeeCode: name, branchId, departmentId, status: "ACTIVE" } });
    await db.employeeDocument.create({ data: { companyId: cid, employeeId: e.id, documentType: "OTHER", status: "MISSING", notes: `DOC_MARKER_${name}` } });
    return e.id;
  };
  await employee("IN_BOTH", companyId, branchA, deptA);
  await employee("ONLY_EXPORT", companyId, branchA, deptB);
  await employee("ONLY_MODULE", companyId, branchB, deptA);
  const foreign = await employee("OTHER_TENANT", otherTenant);
  // Even an inconsistent legacy relation may not leak a different company's employee.
  await db.employeeDocument.create({ data: { companyId, employeeId: foreign, documentType: "OTHER", status: "MISSING", notes: "CROSS_TENANT_ROW" } });
  await grant(scoped, "hr.export", "BRANCH", branchA);
  await grant(scoped, "documents.manage", "DEPARTMENT", deptA);
  await grant(scoped, "payroll.view", "TENANT");
  await grant(limited, "hr.export", "TENANT");
});

afterAll(async () => {
  for (const id of companies.reverse()) {
    await db.employeeDocument.deleteMany({ where: { companyId: id } });
  }
  for (const id of companies) await db.tenant.delete({ where: { id } });
  for (const id of createdPlanIds) await db.plan.delete({ where: { id } });
  await db.$disconnect();
});

describe("HR report permissions shared between preview and direct export", () => {
  it("does not let a tenant-wide export grant bypass a missing module grant", async () => {
    await signIn(limited, "EMPLOYEE");
    const view = await resolveHrReportAccess(actor(limited, "EMPLOYEE"));
    const counts = await getHrReportCounts(companyId, view.grants);
    expect(counts.get("employee-master")).toBe(3);
    expect(counts.has("missing-documents")).toBe(false);
    for (const type of ["documents-expiry", "missing-documents", "contracts-expiry", "warnings", "training", "assets", "onboarding", "offboarding", "payroll-runs"]) expect((await GET(req(type))).status).toBe(403);
    const { book, content } = await readBook("all");
    expect(book.worksheets.map(w => w.name)).toEqual(["Summary", "Employee Master", "Headcount", "Leave Balance", "Leave Usage"]);
    expect(content).not.toContain("DOC_MARKER_");
  });
  it("intersects branch export and department module grants, with tenant-safe preview counts", async () => {
    await signIn(scoped, "EMPLOYEE");
    const view = await resolveHrReportAccess(actor(scoped, "EMPLOYEE"));
    const counts = await getHrReportCounts(companyId, view.grants);
    expect(counts.get("employee-master")).toBe(2);
    expect(counts.get("missing-documents")).toBe(1);
    expect(counts.get("documents-expiry")).toBe(1);
    expect(counts.has("payroll-profiles")).toBe(false);
    const { content } = await readBook("missing-documents");
    expect(content).toContain("DOC_MARKER_IN_BOTH");
    for (const hidden of ["ONLY_EXPORT", "ONLY_MODULE", "OTHER_TENANT", "CROSS_TENANT_ROW"]) expect(content).not.toContain(hidden);
    const all = await readBook("all");
    expect(all.content).toContain("ONLY_EXPORT"); // employee-master legitimately shows both branch staff.
    expect(all.book.getWorksheet("Missing Documents")!.rowCount).toBe(2);
    expect(all.book.getWorksheet("Payroll Profiles")).toBeUndefined();
    expect((await GET(req("payroll-runs"))).status).toBe(403);
  });
  it("scopes a legacy branch manager and never exports hidden module sheets", async () => {
    await signIn(branchManager, "BRANCH_MANAGER");
    const view = await resolveHrReportAccess(actor(branchManager, "BRANCH_MANAGER"));
    const counts = await getHrReportCounts(companyId, view.grants);
    expect(counts.get("employee-master")).toBe(2);
    expect(counts.has("documents-expiry")).toBe(false);
    const { book, content } = await readBook("all");
    expect(content).not.toContain("ONLY_MODULE");
    expect(book.getWorksheet("Missing Documents")).toBeUndefined();
    expect(book.getWorksheet("Payroll Run Summary")).toBeUndefined();
  });
  it("keeps owner access across own company, except disallowed plan features", async () => {
    await signIn(owner, "COMPANY_OWNER");
    const view = await resolveHrReportAccess(actor(owner, "COMPANY_OWNER"));
    expect(view.grants.size).toBe(14);
    const counts = await getHrReportCounts(companyId, view.grants);
    expect(counts.get("missing-documents")).toBe(3);
    const all = await readBook("all");
    expect(all.book.worksheets.length).toBe(15);
    expect(all.content).not.toContain("OTHER_TENANT");
    await db.subscription.update({ where: { tenantId: companyId }, data: { planId: growthPlan } });
    const growth = await resolveHrReportAccess(actor(owner, "COMPANY_OWNER"));
    expect(growth.grants.has("payroll-runs")).toBe(false);
    expect((await GET(req("payroll-runs"))).status).toBe(403);
    expect((await readBook("all")).book.getWorksheet("Payroll Run Summary")).toBeUndefined();
    await db.subscription.update({ where: { tenantId: companyId }, data: { planId: trialPlan } });
  });
  it("refuses an oversized authorized report rather than silently omitting records", async () => {
    await signIn(owner, "COMPANY_OWNER");
    const employee = await db.employee.findFirstOrThrow({ where: { companyId, fullName: "IN_BOTH" } });
    await db.employeeDocument.createMany({ data: Array.from({ length: 5000 }, () => ({ companyId, employeeId: employee.id, documentType: "OTHER" as const, status: "MISSING" as const, notes: "CAP_FIXTURE" })) });
    try {
      const single = await GET(req("missing-documents"));
      expect(single.status).toBe(413);
      expect(await single.json()).toEqual({ error: "HR_REPORT_TOO_MANY_ROWS" });
      expect((await GET(req("all"))).status).toBe(413);
    } finally {
      await db.employeeDocument.deleteMany({ where: { companyId, notes: "CAP_FIXTURE" } });
    }
  });
  it("revocation takes effect on subsequent preview/download requests", async () => {
    await signIn(scoped, "EMPLOYEE");
    await db.userRoleAssignment.updateMany({ where: { companyId, userId: scoped, scopeType: "BRANCH" }, data: { revokedAt: new Date() } });
    expect((await resolveHrReportAccess(actor(scoped, "EMPLOYEE"))).grants.size).toBe(0);
    expect((await GET(req("all"))).status).toBe(403);
  });
});

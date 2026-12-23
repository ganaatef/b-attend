/** Runtime tests: approved payroll figures stay as approved, one decision per request, and every tried account locks. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";
import { NextRequest } from "next/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { cookies } from "next/headers";
import { cancelRequestAction, decideRequestAction } from "@/app/(tenant)/approvals/actions";
import {
  approvePayrollAdjustmentAction, approvePayrollRunAction, createPayrollAdjustmentAction, createPayrollRunAction, generatePayrollLinesAction,
  movePayrollRunToReviewAction, recalculatePayrollRunAction, reopenPayrollRunAction,
} from "@/app/(tenant)/hr/actions";
import { GET as coach } from "@/app/api/coach/employee-summary/route";
import { POST as staffLogin } from "@/app/api/mobile/auth/login/route";
import { recalculateSingleLine } from "@/lib/hr/payroll";
import { SEAT_PLAN_SLUG } from "@/lib/billing/seat-pricing";
import { dayKeyFromYmd } from "@/lib/time/tenant-time";

const SECRET = "battend-test-secret-1234567890-abcdefgh";
const db = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const shared = `shared-${suffix}@fix.test`;
let companyId = "", otherId = "", ownerId = "", staffId = "", employeeId = "", colleagueId = "", runId = "";

async function signIn(sub: string, role: string) {
  const value = await new SignJWT({ kind: "tenant", role, tenantId: companyId, sub, name: role, email: `${role}-${suffix}@fix.test` })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(SECRET));
  vi.mocked(cookies).mockResolvedValue({ get: (name: string) => (name === "battend_session" ? { name, value } : undefined), set: vi.fn(), delete: vi.fn() } as never);
}
const form = (values: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(values)) f.set(k, v); return f; };
const net = async () => (await db.payrollRunLine.findFirstOrThrow({ where: { payrollRunId: runId, employeeId } })).netAmount;
const setSalary = (baseSalary: number) => db.payrollProfile.updateMany({ where: { companyId, employeeId }, data: { baseSalary } });

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  const plan = await db.plan.findUniqueOrThrow({ where: { slug: SEAT_PLAN_SLUG } });
  const make = async (key: string) => {
    const id = (await db.tenant.create({ data: { name: key, slug: `${key}-${suffix}`, ownerEmail: `${key}-${suffix}@fix.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
    await db.companySettings.create({ data: { companyId: id, timezone: "Africa/Cairo" } });
    await db.subscription.create({ data: { tenantId: id, planId: plan.id, status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000), monthlyAmount: 100, annualAmount: 0, seats: 10 } });
    return id;
  };
  companyId = await make("fix");
  otherId = await make("fix-other");
  ownerId = (await db.user.create({ data: { companyId, email: `owner-${suffix}@fix.test`, passwordHash: "x", name: "Owner", role: "COMPANY_OWNER", status: "ACTIVE" } })).id;
  employeeId = (await db.employee.create({ data: { companyId, employeeCode: "F1", fullName: "Fixed Pay", status: "ACTIVE" } })).id;
  colleagueId = (await db.employee.create({ data: { companyId, employeeCode: "F2", fullName: "Colleague", status: "ACTIVE" } })).id;
  staffId = (await db.user.create({ data: { companyId, email: shared, passwordHash: "x", name: "Staff", role: "EMPLOYEE", status: "ACTIVE", employeeId } })).id;
  await db.employee.update({ where: { id: employeeId }, data: { userId: staffId } });
  await db.user.create({ data: { companyId: otherId, email: shared, passwordHash: "x", name: "Staff elsewhere", role: "EMPLOYEE", status: "ACTIVE" } });
  for (const id of [employeeId, colleagueId]) await db.payrollProfile.create({ data: { companyId, employeeId: id, baseSalary: 6000, salaryType: "MONTHLY" } });
  await signIn(ownerId, "COMPANY_OWNER");
});

afterAll(async () => { await db.$disconnect(); });

describe("an approved payroll run", () => {
  it("fills a draft that was left without lines", async () => {
    runId = (await db.payrollRun.create({ data: { companyId, month: 3, year: 2026, status: "DRAFT", createdById: ownerId } })).id;
    expect(await generatePayrollLinesAction(runId)).toMatchObject({ ok: true });
    expect(await db.payrollRun.count({ where: { companyId } })).toBe(1);
    expect(await net()).toBeGreaterThan(0);
    expect(await createPayrollRunAction({}, form({ month: "3", year: "2026" }))).toMatchObject({ ok: false });
  });

  it("waits for its adjustments, then keeps the approved figures", async () => {
    expect(await movePayrollRunToReviewAction(runId)).toMatchObject({ ok: true });
    const bonus = await createPayrollAdjustmentAction({}, form({ employeeId, payrollRunId: runId, type: "BONUS", amount: "500", reason: "Bonus" })) as { id: string };
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: false });
    expect(await approvePayrollAdjustmentAction(bonus.id)).toMatchObject({ ok: true });
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: true });

    const approved = await net();
    await setSalary(9000);
    const line = await db.payrollRunLine.findFirstOrThrow({ where: { payrollRunId: runId, employeeId } });
    expect(await recalculatePayrollRunAction(runId)).toMatchObject({ ok: false });
    expect(await recalculateSingleLine(line.id, companyId)).toMatchObject({ ok: false });
    expect(await createPayrollAdjustmentAction({}, form({ employeeId, payrollRunId: runId, type: "BONUS", amount: "100", reason: "Late" }))).toMatchObject({ ok: false });
    expect(await net()).toBe(approved);
  });

  it("changes only after the approval is withdrawn, on record", async () => {
    const approved = await net();
    expect(await reopenPayrollRunAction(runId)).toMatchObject({ ok: true });
    expect(await recalculatePayrollRunAction(runId)).toMatchObject({ ok: true, recalculated: 2 });
    expect(await net()).toBeGreaterThan(approved);
    expect(await db.auditLog.count({ where: { companyId, action: "PAYROLL_RUN_REOPENED", entityId: runId } })).toBe(1);
    await db.payrollRun.update({ where: { id: runId }, data: { status: "LOCKED" } });
    expect(await reopenPayrollRunAction(runId)).toMatchObject({ ok: false });
  });
});

describe("requests and access", () => {
  it("two managers deciding together: one decision counts", async () => {
    const request = await db.approvalRequest.create({ data: { companyId, employeeId, type: "PERMISSION_REQUEST", status: "PENDING", reason: "Doctor", date: dayKeyFromYmd("2026-03-05"), requestedById: staffId } });
    const results = await Promise.all((["APPROVED", "REJECTED", "APPROVED", "REJECTED"] as const).map((decision) => decideRequestAction(null, form({ requestId: request.id, decision, managerNotes: "Decided" }))));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await cancelRequestAction(request.id)).toMatchObject({ ok: false });
  });

  it("an employee cannot read a colleague's coach summary, with any old role", async () => {
    const ask = (id: string) => coach(new NextRequest(`http://localhost/api/coach/employee-summary?employeeId=${id}`));
    for (const role of ["EMPLOYEE", "SUPERVISOR"]) {
      await signIn(staffId, role);
      expect((await ask(colleagueId)).status).toBe(403);
    }
  });

  it("wrong passwords lock the account in every company that has the email", async () => {
    const login = () => staffLogin(new NextRequest("http://localhost/api/mobile/auth/login", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": `10.9.${Date.now() % 250}.1` }, body: JSON.stringify({ email: shared, password: "wrong-pass-1" }) }));
    for (let i = 0; i < 5; i++) expect((await login()).status).toBe(401);
    const accounts = await db.user.findMany({ where: { email: shared }, select: { lockedUntil: true } });
    expect(accounts).toHaveLength(2);
    for (const account of accounts) expect(account.lockedUntil).not.toBeNull();
  });

  it("one address is stopped after too many wrong passwords", async () => {
    const login = (i: number) => staffLogin(new NextRequest("http://localhost/api/mobile/auth/login", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "10.8.8.8" }, body: JSON.stringify({ email: `nobody${i}-${suffix}@fix.test`, password: "wrong-pass-1" }) }));
    const codes: number[] = [];
    for (let i = 0; i < 215; i++) codes.push((await login(i)).status);
    expect(codes[0]).toBe(401);
    expect(codes).toContain(429);
  });
});

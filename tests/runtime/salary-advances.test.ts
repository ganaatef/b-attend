/**
 * Runtime tests — salary advances (سلفة) against a real database: an
 * employee asks for an advance in the TeamLano app, HR approves it on
 * the web, and the payroll run for the following month deducts it and marks
 * it DEDUCTED. Cancelling that run hands the advance to the next run.
 *
 * Requires DATABASE_URL pointing to a throwaway test database with all
 * migrations applied.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";
import { NextRequest } from "next/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { cookies } from "next/headers";
import { GET as getMobileAdvances, POST as postMobileAdvance } from "@/app/api/mobile/advances/route";
import { approveSalaryAdvanceAction, recordSalaryAdvanceAction, cancelSalaryAdvanceAction } from "@/app/(tenant)/hr/advances/actions";
import { approvePayrollRunAction, cancelPayrollRunAction, createPayrollRunAction, lockPayrollRunAction, movePayrollRunToReviewAction, recalculatePayrollRunAction, reopenPayrollRunAction } from "@/app/(tenant)/hr/actions";
import { payrollFinancialBlockers } from "@/lib/hr/payroll-approval";
import { recalculateSingleLine } from "@/lib/hr/payroll";
import { FINANCIAL_INPUT_CHANGED } from "@/lib/hr/payroll-adjustments";
import { ADVANCE_LATER_RUN_MESSAGE, createSalaryAdvance } from "@/lib/hr/salary-advances";
import { PAYROLL_BUSY_MESSAGE, tryPayrollTransitionLock, tryPayrollMutationLock } from "@/lib/hr/payroll-guard";
import { createMobileSessionToken } from "@/lib/auth/session";
import { SEAT_PLAN_SLUG } from "@/lib/billing/seat-pricing";
import { DEFAULT_TENANT_TIME_ZONE, tenantToday } from "@/lib/time/tenant-time";

const SECRET = "battend-test-secret-1234567890-abcdefgh";
const PASSWORD_HASH_FIXTURE = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const db = new PrismaClient();
const unique = Date.now();
const mail = (name: string) => `${name}-${unique}@advances.test`;

// The tenant's current month and the two after it (the tenant uses Africa/Cairo).
const todayYmd = tenantToday(DEFAULT_TENANT_TIME_ZONE).ymd;
const shift = (offset: number) => {
  const d = new Date(Date.UTC(Number(todayYmd.slice(0, 4)), Number(todayYmd.slice(5, 7)) - 1 + offset, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
};
const THIS_MONTH = shift(0);
const NEXT_MONTH = shift(1);
const MONTH_AFTER = shift(2);

let tenantId: string;
let ownerUserId: string;
let employeeId: string;
let mobileToken: string;

async function asOwner() {
  const value = await new SignJWT({ kind: "tenant", role: "COMPANY_OWNER", tenantId, sub: ownerUserId, name: "Owner", email: mail("owner") })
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

function mobileRequest(method: "GET" | "POST", body?: unknown) {
  return new NextRequest("http://localhost/api/mobile/advances", {
    method,
    headers: { authorization: `Bearer ${mobileToken}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(values)) fd.set(key, value);
  return fd;
}

async function createRun(period: { year: number; month: number }): Promise<string> {
  await asOwner();
  const result = await createPayrollRunAction({}, form({ month: String(period.month), year: String(period.year) }));
  if (!result.ok || !("id" in result) || !result.id) throw new Error(`payroll run failed: ${JSON.stringify(result)}`);
  return result.id;
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  const plan = await db.plan.findUnique({ where: { slug: SEAT_PLAN_SLUG } });
  if (!plan) throw new Error("per-employee plan missing: apply migrations first");

  tenantId = (await db.tenant.create({
    data: { name: "Advance Grill", slug: `advance-grill-${unique}`, ownerEmail: mail("owner"), ownerName: "Owner", ownerPhone: "+201001112277", status: "ACTIVE" },
  })).id;
  const now = new Date();
  await db.subscription.create({
    data: { tenantId, planId: plan.id, status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodStart: now, currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000), monthlyAmount: 100, annualAmount: 0, seats: 10 },
  });
  ownerUserId = (await db.user.create({
    data: { companyId: tenantId, email: mail("owner"), passwordHash: PASSWORD_HASH_FIXTURE, name: "Owner", role: "COMPANY_OWNER", status: "ACTIVE" },
  })).id;
  employeeId = (await db.employee.create({
    data: { companyId: tenantId, employeeCode: "AG001", fullName: "Mostafa Grill", status: "ACTIVE" },
  })).id;
  const staff = await db.user.create({
    data: { companyId: tenantId, email: mail("staff"), passwordHash: PASSWORD_HASH_FIXTURE, name: "Mostafa Grill", role: "EMPLOYEE", status: "ACTIVE", employeeId },
  });
  await db.employee.update({ where: { id: employeeId }, data: { userId: staff.id } });
  await db.payrollProfile.create({
    data: { companyId: tenantId, employeeId, baseSalary: 6000, salaryType: "MONTHLY", currency: "EGP" },
  });
  mobileToken = await createMobileSessionToken({ sub: staff.id, kind: "tenant", role: "EMPLOYEE", tenantId, name: "Mostafa Grill", email: mail("staff") });
});

afterAll(async () => {
  if (tenantId) {
    await db.salaryAdvance.deleteMany({ where: { companyId: tenantId } });
    await db.payrollRun.deleteMany({ where: { companyId: tenantId } });
    await db.payrollProfile.deleteMany({ where: { companyId: tenantId } });
    await db.auditLog.deleteMany({ where: { companyId: tenantId } });
    await db.user.deleteMany({ where: { companyId: tenantId } });
    await db.employee.deleteMany({ where: { companyId: tenantId } });
    await db.subscription.deleteMany({ where: { tenantId } });
    await db.tenant.deleteMany({ where: { id: tenantId } });
  }
  await db.$disconnect();
});

describe("salary advance from the mobile app to payroll", () => {
  let advanceId: string;
  let recordedId: string;

  it("serializes allowance checks and reports retryable conflict across web and mobile", async () => {
    const request = { companyId: tenantId, employeeId, amount: 4000, requestedById: ownerUserId };
    const results = await Promise.all([createSalaryAdvance(request), createSalaryAdvance(request)]);
    const successful = results.filter(r => r.ok);
    expect(successful).toHaveLength(1);
    const id = successful[0].advance.id;
    try {
      expect(await createSalaryAdvance(request)).toMatchObject({ ok: false, code: "ADVANCE_ABOVE_LIMIT", maxAmount: 2000 });
      await asOwner();
      // A genuine payroll reader/writer barrier on a separate connection.
      let ready!: (ok: boolean) => void, release!: () => void;
      const acquired = new Promise<boolean>(resolve => { ready = resolve; });
      const done = new Promise<void>(resolve => { release = resolve; });
      const holder = db.$transaction(async tx => {
        ready(await tryPayrollMutationLock(tx, tenantId));
        await done;
      }, { isolationLevel: "ReadCommitted", timeout: 30_000 }).catch(error => { ready(false); throw error; });
      try {
        expect(await acquired).toBe(true);
        const blocked = await postMobileAdvance(mobileRequest("POST", { amount: 100 }));
        expect(blocked.status).toBe(409);
        expect(await blocked.json()).toEqual({ error: "PAYROLL_BUSY" });
        expect(await approveSalaryAdvanceAction(id, { ok: false, error: "" }, form({}))).toEqual({ ok: false, error: PAYROLL_BUSY_MESSAGE });
        expect(await cancelSalaryAdvanceAction(id, { ok: false, error: "" }, form({}))).toEqual({ ok: false, error: PAYROLL_BUSY_MESSAGE });
        expect(await db.$transaction(tx => tryPayrollTransitionLock(tx, tenantId + "-unrelated"))).toBe(true);
        expect((await db.salaryAdvance.findUniqueOrThrow({ where: { id } })).status).toBe("PENDING");
      } finally { release(); await holder; }
      expect(await db.salaryAdvance.count({ where: { companyId: tenantId } })).toBe(1);
    } finally {
      await db.salaryAdvance.deleteMany({ where: { companyId: tenantId, id } });
    }
  });

  it("refuses an advance above the monthly salary", async () => {
    const response = await postMobileAdvance(mobileRequest("POST", { amount: 6001, reason: "Too much" }));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "ADVANCE_ABOVE_LIMIT", maxAmount: 6000 });
    expect((await postMobileAdvance(mobileRequest("POST", { amount: 0 }))).status).toBe(400);
  });

  it("an employee asks for an advance and sees what is left", async () => {
    const response = await postMobileAdvance(mobileRequest("POST", { amount: 1500, reason: "School fees" }));
    expect(response.status).toBe(201);
    const advance = await response.json();
    expect(advance).toMatchObject({ amount: 1500, currency: "EGP", status: "PENDING", deductMonth: null });
    advanceId = advance.id;

    const list = await (await getMobileAdvances(mobileRequest("GET"))).json();
    expect(list).toMatchObject({ canRequest: true, maxAmount: 4500, outstanding: 1500 });
    expect(list.advances.map((a: { id: string }) => a.id)).toEqual([advanceId]);
  });

  it("HR approves it for next month's payroll, and records another advance", async () => {
    await asOwner();
    expect(await approveSalaryAdvanceAction(advanceId, { ok: false, error: "" }, form({ decisionNote: "Approved, good luck" }))).toEqual({ ok: true, error: "" });
    const approved = await db.salaryAdvance.findUniqueOrThrow({ where: { id: advanceId } });
    expect(approved.status).toBe("APPROVED");
    expect(approved.decidedById).toBe(ownerUserId);
    expect(approved.deductMonth?.toISOString()).toBe(new Date(Date.UTC(NEXT_MONTH.year, NEXT_MONTH.month - 1, 1)).toISOString());
    // A second decision does nothing.
    expect((await approveSalaryAdvanceAction(advanceId, { ok: false, error: "" }, form({}))).ok).toBe(false);

    expect(await recordSalaryAdvanceAction({ ok: false, error: "" }, form({ employeeId, amount: "5000" }))).toMatchObject({ ok: false });
    expect(await recordSalaryAdvanceAction({ ok: false, error: "" }, form({ employeeId, amount: "1000", reason: "Handed in cash" }))).toEqual({ ok: true, error: "" });
    const recorded = await db.salaryAdvance.findFirstOrThrow({ where: { companyId: tenantId, amount: 1000 } });
    expect(recorded).toMatchObject({ status: "APPROVED", decidedById: ownerUserId, requestedById: ownerUserId });
    recordedId = recorded.id;

    const audit = await db.auditLog.findMany({ where: { companyId: tenantId, entityType: "SalaryAdvance" }, select: { action: true } });
    expect(audit.map((a) => a.action).sort()).toEqual(["SALARY_ADVANCE_APPROVED", "SALARY_ADVANCE_RECORDED", "SALARY_ADVANCE_REQUESTED"]);
  });

  it("this month's run does not deduct it", async () => {
    const runId = await createRun(THIS_MONTH);
    expect(await db.salaryAdvance.count({ where: { companyId: tenantId, deductInPayrollRunId: runId } })).toBe(0);
    const line = await db.payrollRunLine.findFirstOrThrow({ where: { payrollRunId: runId, employeeId } });
    expect(line).toMatchObject({ grossDeductions: 0, netAmount: 6000 });
  });

  it("next month's run deducts both advances and marks them DEDUCTED", async () => {
    const runId = await createRun(NEXT_MONTH);
    const advances = await db.salaryAdvance.findMany({ where: { id: { in: [advanceId, recordedId] } } });
    expect(advances.every((a) => a.status === "DEDUCTED" && a.deductInPayrollRunId === runId)).toBe(true);

    const line = await db.payrollRunLine.findFirstOrThrow({ where: { payrollRunId: runId, employeeId } });
    expect(line).toMatchObject({ baseSalary: 6000, grossDeductions: 2500, netAmount: 3500, incomeTax: 0 });
    expect(line.notes).toContain("Salary advance deduction: 2500 (2 advances)");

    const list = await (await getMobileAdvances(mobileRequest("GET"))).json();
    expect(list).toMatchObject({ maxAmount: 6000, outstanding: 0 });
    expect(list.advances.find((a: { id: string }) => a.id === advanceId)).toMatchObject({ status: "DEDUCTED", deductMonth: `${NEXT_MONTH.year}-${String(NEXT_MONTH.month).padStart(2, "0")}` });

    // Cancelling keeps history and enables a replacement for the same month.
    await asOwner();
    expect(await cancelPayrollRunAction(runId)).toEqual({ ok: true });
    const released = await db.salaryAdvance.findMany({ where: { id: { in: [advanceId, recordedId] } } });
    expect(released.every((a) => a.status === "APPROVED" && a.deductInPayrollRunId === null)).toBe(true);

    const replacementRunId = await createRun(NEXT_MONTH);
    expect(replacementRunId).not.toBe(runId);
    const original = await db.payrollRun.findUniqueOrThrow({ where: { id: runId } });
    expect(original.status).toBe("CANCELLED");
    const replacementLine = await db.payrollRunLine.findFirstOrThrow({ where: { payrollRunId: replacementRunId, employeeId } });
    expect(replacementLine).toMatchObject({ grossDeductions: 2500, netAmount: 3500 });
    expect(await db.salaryAdvance.count({ where: { companyId: tenantId, status: "DEDUCTED", deductInPayrollRunId: replacementRunId } })).toBe(2);
    await expect(createRun(NEXT_MONTH)).rejects.toThrow("already exists");

    const laterRunId = await createRun(MONTH_AFTER);
    const laterLine = await db.payrollRunLine.findFirstOrThrow({ where: { payrollRunId: laterRunId, employeeId } });
    expect(laterLine).toMatchObject({ grossDeductions: 0, netAmount: 6000 });
  });
  it("reconciles an advance approved after generation only in the earlier eligible run, with repeat-safe recalculation", async () => {
    const due = shift(3), later = shift(4);
    const dueRun = await createRun(due);
    const date = new Date(Date.UTC(due.year, due.month - 1, 1));
    const key = date.toISOString().slice(0, 7);
    expect(await recordSalaryAdvanceAction({ ok: false, error: "" }, form({ employeeId, amount: "700", deductMonth: key }))).toEqual({ ok: true, error: "" });
    const late = await db.salaryAdvance.findFirstOrThrow({ where: { companyId: tenantId, amount: 700 } });
    const laterRun = await createRun(later);
    expect(await db.salaryAdvance.findUniqueOrThrow({ where: { id: late.id } })).toMatchObject({ status: "APPROVED", deductInPayrollRunId: null });
    expect(await db.payrollRunLine.findFirstOrThrow({ where: { payrollRunId: laterRun, employeeId } })).toMatchObject({ grossDeductions: 0 });
    expect(await movePayrollRunToReviewAction(dueRun)).toMatchObject({ ok: true });
    expect(await payrollFinancialBlockers({ id: dueRun, companyId: tenantId })).toEqual([employeeId]);
    expect(await approvePayrollRunAction(dueRun)).toMatchObject({ ok: false, error: FINANCIAL_INPUT_CHANGED });
    expect(await recalculatePayrollRunAction(laterRun)).toMatchObject({ ok: true });
    expect(await db.salaryAdvance.findUniqueOrThrow({ where: { id: late.id } })).toMatchObject({ status: "APPROVED", deductInPayrollRunId: null });
    const dueLine = await db.payrollRunLine.findFirstOrThrow({ where: { payrollRunId: dueRun, employeeId } });
    const recalculations = await Promise.all([
      recalculateSingleLine(dueLine.id, tenantId),
      recalculateSingleLine(dueLine.id, tenantId),
    ]);
    expect(recalculations.every(r => r.ok)).toBe(true);
    expect(await recalculatePayrollRunAction(dueRun)).toMatchObject({ ok: true });
    expect(await db.salaryAdvance.findUniqueOrThrow({ where: { id: late.id } })).toMatchObject({ status: "DEDUCTED", deductInPayrollRunId: dueRun });
    expect(await db.payrollRunLine.findFirstOrThrow({ where: { payrollRunId: dueRun, employeeId } })).toMatchObject({ grossDeductions: 700, netAmount: 5300 });
    expect(await approvePayrollRunAction(dueRun)).toMatchObject({ ok: true });
    // New approvals cannot silently enter a closed month.
    const pending = await createSalaryAdvance({ companyId: tenantId, employeeId, amount: 200, requestedById: ownerUserId });
    expect(pending.ok).toBe(true);
    if (!pending.ok) throw new Error("expected pending advance");
    expect(await approveSalaryAdvanceAction(pending.advance.id, { ok: false, error: "" }, form({ deductMonth: key }))).toMatchObject({ ok: false, error: "The selected advance deduction month is approved or locked. Choose an open month or reopen the approved run." });
    expect(await recordSalaryAdvanceAction({ ok: false, error: "" }, form({ employeeId, amount: "201", deductMonth: key }))).toMatchObject({ ok: false });
    expect(await db.salaryAdvance.findUniqueOrThrow({ where: { id: pending.advance.id } })).toMatchObject({ status: "PENDING" });
    // Legacy late write before lock must be reconciled explicitly.
    const legacy = await db.salaryAdvance.create({ data: { companyId: tenantId, employeeId, amount: 130, status: "APPROVED", deductMonth: date } });
    expect(await lockPayrollRunAction(dueRun)).toMatchObject({ ok: false, error: FINANCIAL_INPUT_CHANGED });
    expect(await reopenPayrollRunAction(dueRun)).toMatchObject({ ok: true });
    expect(await recalculatePayrollRunAction(dueRun)).toMatchObject({ ok: true });
    expect(await db.salaryAdvance.findUniqueOrThrow({ where: { id: legacy.id } })).toMatchObject({ status: "DEDUCTED", deductInPayrollRunId: dueRun });
    expect(await db.payrollRunLine.findFirstOrThrow({ where: { payrollRunId: dueRun, employeeId } })).toMatchObject({ grossDeductions: 830, netAmount: 5170 });
  });

  it("does not silently relocate a deduction already claimed by a later open run", async () => {
    const intended = shift(5), later = shift(6);
    const key = new Date(Date.UTC(intended.year, intended.month - 1, 1)).toISOString().slice(0, 7);
    expect(await recordSalaryAdvanceAction({ ok: false, error: "" }, form({ employeeId, amount: "333", deductMonth: key }))).toEqual({ ok: true, error: "" });
    const advance = await db.salaryAdvance.findFirstOrThrow({ where: { companyId: tenantId, amount: 333 } });
    const laterRun = await createRun(later);
    expect(await db.salaryAdvance.findUniqueOrThrow({ where: { id: advance.id } })).toMatchObject({ status: "DEDUCTED", deductInPayrollRunId: laterRun });
    await expect(createRun(intended)).rejects.toThrow(ADVANCE_LATER_RUN_MESSAGE);
    expect(await db.payrollRun.count({ where: { companyId: tenantId, ...intended } })).toBe(0);
    // Cancellation unclaims, with explicit operator intervention. Retrying the
    // intended month takes it once and the replacement later month no longer does.
    expect(await cancelPayrollRunAction(laterRun)).toMatchObject({ ok: true });
    const intendedRun = await createRun(intended);
    expect(await db.salaryAdvance.findUniqueOrThrow({ where: { id: advance.id } })).toMatchObject({ status: "DEDUCTED", deductInPayrollRunId: intendedRun });
    const replacement = await createRun(later);
    expect(await db.payrollRunLine.findFirstOrThrow({ where: { payrollRunId: replacement, employeeId } })).toMatchObject({ grossDeductions: 0 });
  });

});

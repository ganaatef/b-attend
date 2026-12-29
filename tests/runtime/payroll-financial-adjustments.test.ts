/** Synthetic payroll financial decision/approval races on real PostgreSQL. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient, type Prisma } from "@prisma/client";
import { SignJWT } from "jose";
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
import { cookies } from "next/headers";
import { approvePayrollAdjustmentAction, approvePayrollRunAction, cancelPayrollAdjustmentAction, createPayrollAdjustmentAction, createPayrollRunAction, lockPayrollRunAction, movePayrollRunToReviewAction, rejectPayrollAdjustmentAction, reopenPayrollRunAction, recalculatePayrollRunAction } from "@/app/(tenant)/hr/actions";
import { payrollFinancialBlockers } from "@/lib/hr/payroll-approval";
import { ADJUSTMENT_LINE_MISSING, ADJUSTMENT_RECALC_FAILED, FINANCIAL_INPUT_CHANGED } from "@/lib/hr/payroll-adjustments";
import * as payroll from "@/lib/hr/payroll";
import { deductPenaltyInRun, decidePenaltyCase, approvedDaysInMonth } from "@/lib/hr/penalty-cases";
import { PAYROLL_BUSY_MESSAGE, tryPayrollMutationLock, tryPayrollTransitionLock } from "@/lib/hr/payroll-guard";
import { SEAT_PLAN_SLUG } from "@/lib/billing/seat-pricing";
import { dayKeyFromYmd } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const secret = "synthetic-financial-adjustment-test-secret";
const suffix = `financial-${Date.now()}-${Math.random().toString(36).slice(2)}`;
let companyId: string, otherCompanyId: string, ownerId: string, employeeId: string;
const actor = () => ({ companyId, userId: ownerId, role: "COMPANY_OWNER", email: `${suffix}@example.com` });
function form(entries: Record<string, string>) {
  const values = new FormData();
  for (const [key, val] of Object.entries(entries)) values.set(key, val);
  return values;
}
async function reviewRun(month: number) {
  const created = await createPayrollRunAction({}, form({ month: String(month), year: "2025" }));
  expect(created.ok).toBe(true);
  const id = (created as { id: string }).id;
  expect(await movePayrollRunToReviewAction(id)).toMatchObject({ ok: true });
  return id;
}
const line = (runId: string) => db.payrollRunLine.findFirstOrThrow({ where: { companyId, payrollRunId: runId, employeeId } });
const adjustment = (runId: string, employee = employeeId, amount = 500) => createPayrollAdjustmentAction({}, form({ employeeId: employee, payrollRunId: runId, type: "BONUS", amount: String(amount), reason: "Synthetic QA bonus" }));
const row = (id: string) => db.payrollAdjustment.findUniqueOrThrow({ where: { id } });
const penalty = () => db.penaltyCase.create({ data: { companyId, employeeId, occurredOn: dayKeyFromYmd("2025-06-02"), title: "Synthetic QA only", days: 1, occurrence: 1, status: "APPROVED", requestedById: ownerId } });

async function duringLock(lock: (tx: Prisma.TransactionClient, companyId: string) => Promise<boolean>, concurrent: () => Promise<void>) {
  let signal!: (ok: boolean) => void, release!: () => void;
  const ready = new Promise<boolean>(r => { signal = r; });
  const done = new Promise<void>(r => { release = r; });
  const holder = db.$transaction(async tx => {
    signal(await lock(tx, companyId));
    await done;
  }, { isolationLevel: "ReadCommitted", timeout: 30000 }).catch(error => { signal(false); throw error; });
  try { expect(await ready).toBe(true); await concurrent(); }
  finally { release(); await holder; }
}
beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", secret);
  const plan = await db.plan.findUniqueOrThrow({ where: { slug: SEAT_PLAN_SLUG } });
  const make = async (slug: string) => {
    const id = (await db.tenant.create({ data: { name: "Synthetic QA only", slug, ownerEmail: `${slug}@example.com`, ownerName: "QA", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
    await db.companySettings.create({ data: { companyId: id, timezone: "Africa/Cairo", payrollCloseDay: 25 } });
    await db.subscription.create({ data: { tenantId: id, planId: plan.id, status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now()+30*86400000), monthlyAmount: 100, annualAmount: 0, seats: 10 } });
    return id;
  };
  companyId = await make(suffix);
  otherCompanyId = await make(suffix+"-other");
  ownerId = (await db.user.create({ data: { companyId, email: actor().email, passwordHash: "x", name: "QA", role: "COMPANY_OWNER", status: "ACTIVE" } })).id;
  employeeId = (await db.employee.create({ data: { companyId, employeeCode: "QA1", fullName: "Synthetic QA staff", status: "ACTIVE" } })).id;
  await db.payrollProfile.create({ data: { companyId, employeeId, baseSalary: 6000, salaryType: "MONTHLY" } });
  const token = await new SignJWT({ kind: "tenant", role: "COMPANY_OWNER", tenantId: companyId, sub: ownerId, name: "QA", email: actor().email }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(secret));
  vi.mocked(cookies).mockResolvedValue({ get: (name: string) => name === "battend_session" ? { name, value: token } : undefined, set: vi.fn(), delete: vi.fn() } as never);
});
afterAll(async () => {
  if (companyId) await db.tenant.delete({ where: { id: companyId } });
  if (otherCompanyId) await db.tenant.delete({ where: { id: otherCompanyId } });
  await db.$disconnect();
});

describe("financial adjustment transaction", () => {
  it("serializes adjustments against payroll transition, preserves tenant independence, and pays a decided bonus once", async () => {
    const runId = await reviewRun(3);
    const before = await line(runId);
    const pending = await adjustment(runId);
    expect(pending.ok).toBe(true);
    const id = (pending as { id: string }).id;
    await duringLock(tryPayrollTransitionLock, async () => {
      expect(await adjustment(runId)).toMatchObject({ ok: false, error: PAYROLL_BUSY_MESSAGE });
      expect(await approvePayrollAdjustmentAction(id)).toMatchObject({ ok: false, error: PAYROLL_BUSY_MESSAGE });
      expect(await rejectPayrollAdjustmentAction(id)).toMatchObject({ ok: false, error: PAYROLL_BUSY_MESSAGE });
      expect(await cancelPayrollAdjustmentAction(id)).toMatchObject({ ok: false, error: PAYROLL_BUSY_MESSAGE });
      expect(await payroll.recalculateSingleLine(before.id, companyId)).toMatchObject({ ok: false, error: PAYROLL_BUSY_MESSAGE });
      expect(await db.$transaction(tx => tryPayrollTransitionLock(tx, otherCompanyId))).toBe(true);
    });
    expect(await row(id)).toMatchObject({ status: "PENDING" });
    expect(await line(runId)).toMatchObject({ grossAdditions: 0, netAmount: before.netAmount });
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: false });
    const results = await Promise.all([approvePayrollAdjustmentAction(id), approvePayrollAdjustmentAction(id)]);
    expect(results.filter(r => r.ok)).toHaveLength(1);
    expect(await line(runId)).toMatchObject({ grossAdditions: 500, netAmount: before.netAmount+500 });
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: true });
    expect(await adjustment(runId)).toMatchObject({ ok: false });
    expect(await approvePayrollAdjustmentAction(id)).toMatchObject({ ok: false });
  });

  it("rolls back a decision when line recalculation fails, and permits retry", async () => {
    const runId = await reviewRun(4), before = await line(runId);
    const id = (await adjustment(runId) as { id: string }).id;
    const failure = vi.spyOn(payroll, "recalculateSingleLineInTransaction").mockResolvedValueOnce({ ok: false });
    try {
      expect(await approvePayrollAdjustmentAction(id)).toMatchObject({ ok: false, error: ADJUSTMENT_RECALC_FAILED });
      expect(failure).toHaveBeenCalledTimes(1);
    } finally { failure.mockRestore(); }
    expect(await row(id)).toMatchObject({ status: "PENDING", approvedById: null });
    expect(await line(runId)).toMatchObject({ grossAdditions: 0, netAmount: before.netAmount });
    expect(await approvePayrollAdjustmentAction(id)).toMatchObject({ ok: true });
    expect(await line(runId)).toMatchObject({ grossAdditions: 500 });
  });

  it("catches stale approved bonuses and linked advances without relying on attendance changes", async () => {
    const id = await reviewRun(5);
    const original = await line(id);
    // Simulates legacy/uncoordinated writer; intentionally bypasses app in isolated QA only.
    await db.payrollAdjustment.create({ data: { companyId, employeeId, payrollRunId: id, type: "BONUS", amount: 500, status: "APPROVED" } });
    expect(await payrollFinancialBlockers({ id, companyId })).toEqual([employeeId]);
    expect(await approvePayrollRunAction(id)).toMatchObject({ ok: false, error: FINANCIAL_INPUT_CHANGED });
    expect(await recalculatePayrollRunAction(id)).toMatchObject({ ok: true });
    expect(await approvePayrollRunAction(id)).toMatchObject({ ok: true });
    await db.salaryAdvance.create({ data: { companyId, employeeId, amount: 100, status: "DEDUCTED", deductInPayrollRunId: id } });
    expect(await lockPayrollRunAction(id)).toMatchObject({ ok: false, error: FINANCIAL_INPUT_CHANGED });
    expect(await reopenPayrollRunAction(id)).toMatchObject({ ok: true });
    expect(await recalculatePayrollRunAction(id)).toMatchObject({ ok: true });
    expect(await line(id)).toMatchObject({ grossAdditions: 500, grossDeductions: 100, netAmount: original.netAmount+400 });
  });

  it("does not silently approve an adjustment for an employee absent from a partially generated run", async () => {
    const id = await reviewRun(6);
    const another = await db.employee.create({ data: { companyId, employeeCode: "QA2", fullName: "New synthetic staff", status: "ACTIVE" } });
    const pending = await adjustment(id, another.id);
    expect(pending.ok).toBe(true);
    const adjId = (pending as { id: string }).id;
    expect(await approvePayrollAdjustmentAction(adjId)).toMatchObject({ ok: false, error: ADJUSTMENT_LINE_MISSING });
    expect(await row(adjId)).toMatchObject({ status: "PENDING" });
    expect(await rejectPayrollAdjustmentAction(adjId)).toMatchObject({ ok: true });
    await db.employee.delete({ where: { id: another.id } });
  });

  it("includes penalty claim and recalculation in one transaction and rejects concurrent locking", async () => {
    const runId = await reviewRun(7), before = await line(runId);
    const p = await penalty();
    await duringLock(tryPayrollMutationLock, async () => {
      expect(await deductPenaltyInRun(actor(), p.id, runId)).toEqual({ ok: false, error: "PAYROLL_BUSY" });
    });
    expect(await db.penaltyCase.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ adjustmentId: null });
    const failure = vi.spyOn(payroll, "recalculateSingleLineInTransaction").mockResolvedValueOnce({ ok: false });
    try {
      expect(await deductPenaltyInRun(actor(), p.id, runId)).toEqual({ ok: false, error: "RECALC_FAILED" });
      expect(failure).toHaveBeenCalledTimes(1);
    } finally { failure.mockRestore(); }
    expect(await db.penaltyCase.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ adjustmentId: null });
    expect(await db.payrollAdjustment.count({ where: { companyId, payrollRunId: runId } })).toBe(0);
    const done = await deductPenaltyInRun(actor(), p.id, runId);
    expect(done.ok).toBe(true);
    if (!done.ok) throw new Error("expected penalty deduction");
    expect(await line(runId)).toMatchObject({ grossDeductions: done.amount, netAmount: before.netAmount-done.amount });
    expect(await deductPenaltyInRun(actor(), p.id, runId)).toEqual({ ok: false, error: "ALREADY_LINKED" });
  });
  it("serializes penalty approvals with payroll and enforces the monthly cap on retry", async () => {
    const occurredOn = dayKeyFromYmd("2025-10-02");
    const pending = () => db.penaltyCase.create({ data: { companyId, employeeId, occurredOn, title: "Synthetic cap regression", days: 3, occurrence: 1, status: "PENDING", employeeStatement: "Recorded synthetic employee statement", requestedById: ownerId } });
    const [first, second] = await Promise.all([pending(), pending()]);
    const decision = (caseId: string) => decidePenaltyCase(actor(), { caseId, approve: true });
    await duringLock(tryPayrollMutationLock, async () => {
      expect(await decision(first.id)).toEqual({ ok: false, error: "PAYROLL_BUSY" });
    });
    expect(await db.penaltyCase.findUniqueOrThrow({ where: { id: first.id } })).toMatchObject({ status: "PENDING", warningId: null });
    const results = await Promise.all([decision(first.id), decision(second.id)]);
    expect(results.filter(r => r.ok)).toHaveLength(1);
    const rejectedId = results[0].ok ? second.id : first.id;
    expect(await decision(rejectedId)).toEqual({ ok: false, error: "MONTH_CAP" });
    expect(await approvedDaysInMonth(companyId, employeeId, occurredOn)).toBe(3);
    const decided = await db.penaltyCase.findMany({ where: { id: { in: [first.id, second.id] } } });
    expect(decided.filter(row => row.status === "APPROVED" && row.warningId)).toHaveLength(1);
    expect(decided.filter(row => row.status === "PENDING" && !row.warningId)).toHaveLength(1);
    expect(await decidePenaltyCase({ ...actor(), companyId: otherCompanyId }, { caseId: rejectedId, approve: true })).toMatchObject({ ok: false });
    expect(await decidePenaltyCase(actor(), { caseId: rejectedId, approve: false, notes: "Synthetic rejection" })).toEqual({ ok: true });
    expect(await approvedDaysInMonth(companyId, employeeId, occurredOn)).toBe(3);
  });

  it("preserves a concurrent employee statement and asks HR to review it again", async () => {
    const p = await db.penaltyCase.create({ data: { companyId, employeeId, occurredOn: dayKeyFromYmd("2025-11-02"), title: "Synthetic statement regression", days: 1, occurrence: 1, status: "PENDING", requestedById: ownerId } });
    let ready!: () => void, release!: () => void;
    const changed = new Promise<void>(resolve => { ready = resolve; });
    const finish = new Promise<void>(resolve => { release = resolve; });
    // A separate employee statement writer holds the row but not the payroll
    // barrier. HR reads the old committed value and waits to update the row.
    const holder = db.$transaction(async tx => {
      await tx.penaltyCase.update({ where: { id: p.id }, data: { employeeStatement: "Employee's own account", statementAt: new Date() } });
      ready();
      await finish;
    }, { timeout: 15_000 });
    await changed;
    const decision = decidePenaltyCase(actor(), { caseId: p.id, approve: true, statement: "HR's draft account" });
    let blocked = false;
    try {
      for (let n = 0; n < 100 && !blocked; n++) {
        const [row] = await db.$queryRaw<{ waiting: boolean }[]>`SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE '%UPDATE%PenaltyCase%' AND pid <> pg_backend_pid()) AS waiting`;
        blocked = row.waiting;
        if (!blocked) await new Promise(resolve => setTimeout(resolve, 25));
      }
    } finally { release(); await holder; }
    expect(blocked).toBe(true);
    expect(await decision).toEqual({ ok: false, error: "STATEMENT_CHANGED" });
    expect(await db.penaltyCase.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ status: "PENDING", employeeStatement: "Employee's own account", warningId: null });
    expect(await decidePenaltyCase(actor(), { caseId: p.id, approve: true })).toEqual({ ok: true });
    expect(await db.penaltyCase.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ status: "APPROVED", employeeStatement: "Employee's own account" });
  });

});

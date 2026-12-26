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
import { deductPenaltyInRun } from "@/lib/hr/penalty-cases";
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
});

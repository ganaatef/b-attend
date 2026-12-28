/** Deterministic cross-operation races using two actual PostgreSQL connections. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient, type Prisma } from "@prisma/client";
import { SignJWT } from "jose";
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
import { cookies } from "next/headers";
import { approvePayrollRunAction, updatePayrollProfileAction, deactivatePayrollProfileAction, reopenPayrollRunAction, createPayrollRunAction, movePayrollRunToReviewAction, recalculatePayrollRunAction, lockPayrollRunAction, cancelPayrollRunAction } from "@/app/(tenant)/hr/actions";
import { saveStatutoryConfigAction } from "@/app/(tenant)/settings/payroll-statutory/actions";
import { settleAbsencesAction } from "@/app/(tenant)/attendance/absences/actions";
import { createLeaveRequest } from "@/lib/hr/leave-requests";
import { approveLeaveRequest } from "@/lib/hr/leave-decisions";
import { ensureDefaultLeaveTypes } from "@/lib/hr/leave-balances";
import { decideOvertimeRequest } from "@/lib/attendance/overtime-decisions";
import { PAYROLL_BUSY_MESSAGE, tryPayrollMutationLock, tryPayrollTransitionLock } from "@/lib/hr/payroll-guard";
import { SEAT_PLAN_SLUG } from "@/lib/billing/seat-pricing";
import { dayKeyFromYmd } from "@/lib/time/tenant-time";

const db = new PrismaClient(), secret = "payroll-guard-test-secret-very-long-123456789";
const suffix = `barrier-${Date.now()}-${Math.random().toString(36).slice(2)}`;
let companyId: string, ownerId: string, employeeId: string, leaveTypeId: string, runId: string, leaveId: string, overtimeId: string;
const date = dayKeyFromYmd;
const actor = () => ({ userId: ownerId, email: "qa@barrier.test", role: "COMPANY_OWNER" });
const leaveActor = () => ({ tenantId: companyId, ...actor() });
function form(entries: Record<string, string>) { const data = new FormData(); for (const [key,value] of Object.entries(entries)) data.set(key,value); return data; }
function settle(ymd: string) { return settleAbsencesAction(employeeId, [ymd], { mode: "EXCUSED" }); }
function submitLeave(ymd: string) { return createLeaveRequest({ companyId, employeeId, startYmd: ymd, endYmd: ymd, leaveTypeId, requestedById: ownerId }); }
function decideOT(decision: "APPROVED" | "REJECTED" = "APPROVED") { return decideOvertimeRequest({ companyId, actor: actor(), requestId: overtimeId, decision, notes: decision === "REJECTED" ? "Review closed period" : null }); }

async function duringLock(lock: (tx: Prisma.TransactionClient, companyId: string) => Promise<boolean>, work: (tx: Prisma.TransactionClient) => Promise<void>, concurrent: () => Promise<void>) {
  let signal!: (ok: boolean) => void, release!: () => void;
  const ready = new Promise<boolean>(r => { signal = r; });
  const done = new Promise<void>(r => { release = r; });
  const holder = db.$transaction(async tx => {
    const acquired = await lock(tx, companyId);
    if (acquired) await work(tx);
    signal(acquired);
    await done;
  }, { isolationLevel: "ReadCommitted", timeout: 30_000 }).catch(error => { signal(false); throw error; });
  try {
    expect(await ready).toBe(true);
    await concurrent();
  } finally { release(); await holder; }
}
beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", secret);
  const plan = await db.plan.findUniqueOrThrow({ where: { slug: SEAT_PLAN_SLUG } });
  companyId = (await db.tenant.create({ data: { name: "Barrier QA", slug: suffix, ownerEmail: `${suffix}@qa.test`, ownerName: "QA", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.companySettings.create({ data: { companyId, timezone: "Africa/Cairo", payrollCloseDay: 25 } });
  await db.subscription.create({ data: { tenantId: companyId, planId: plan.id, status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now()+30*86400000), monthlyAmount: 100, annualAmount: 0, seats: 10 } });
  ownerId = (await db.user.create({ data: { companyId, email: `${suffix}@owner.test`, passwordHash: "x", name: "QA", role: "COMPANY_OWNER", status: "ACTIVE" } })).id;
  employeeId = (await db.employee.create({ data: { companyId, employeeCode: "QA1", fullName: "QA staff", status: "ACTIVE" } })).id;
  await db.payrollProfile.create({ data: { companyId, employeeId, baseSalary: 6000, salaryType: "MONTHLY" } });
  await ensureDefaultLeaveTypes(companyId);
  leaveTypeId = (await db.leaveType.findFirstOrThrow({ where: { companyId, code: "UNPAID" } })).id;
  await db.attendanceDay.createMany({ data: ["2025-02-27","2025-03-03","2025-03-05"].map(ymd=>({ companyId, employeeId, date: date(ymd), status: "ABSENT" as const })) });
  leaveId = (await db.leaveRequest.create({ data: { companyId, employeeId, leaveTypeId, startDate: date("2025-03-04"), endDate: date("2025-03-04"), daysCount: 1, status: "PENDING", requestedById: ownerId } })).id;
  overtimeId = (await db.approvalRequest.create({ data: { companyId, employeeId, type: "OVERTIME", date: date("2025-03-06"), proposedMinutes: 60, status: "PENDING" } })).id;
  const value = await new SignJWT({ kind: "tenant", role: "COMPANY_OWNER", tenantId: companyId, sub: ownerId, name: "QA", email: actor().email })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(secret));
  vi.mocked(cookies).mockResolvedValue({ get: (name: string) => (name === "battend_session" ? { name, value } : undefined), set: vi.fn(), delete: vi.fn() } as never);
  const created = await createPayrollRunAction({}, form({ month: "3", year: "2025" }));
  expect(created.ok).toBe(true);
  runId = (created as { id: string }).id;
  expect(await movePayrollRunToReviewAction(runId)).toMatchObject({ ok: true });
});
afterAll(async () => { if (companyId) await db.tenant.delete({ where: { id: companyId } }); await db.$disconnect(); });

describe("cooperative payroll barrier on the real PostgreSQL database", () => {
  it("refuses covered leave, OT and month-close writers while payroll holds its exclusive lock, without changing records", async () => {
    await duringLock(tryPayrollTransitionLock, async()=>{}, async()=>{
      expect(await submitLeave("2025-03-05")).toMatchObject({ ok: false, code: "PAYROLL_BUSY" });
      expect(await approveLeaveRequest(leaveActor(), leaveId)).toMatchObject({ ok: false, error: PAYROLL_BUSY_MESSAGE });
      expect(await decideOT()).toEqual({ ok: false, error: "PAYROLL_BUSY" });
      expect(await settle("2025-02-27")).toMatchObject({ done: 0, failed: ["PAYROLL_BUSY"] });
      expect(await cancelPayrollRunAction(runId)).toMatchObject({ ok: false, error: PAYROLL_BUSY_MESSAGE });
      // An unrelated company lock is never blocked by this company's transition.
      expect(await db.$transaction(tx => tryPayrollTransitionLock(tx, companyId + "-other"))).toBe(true);
    });
    expect(await db.leaveRequest.count({ where: { companyId, startDate: date("2025-03-05") } })).toBe(0);
    expect((await db.leaveRequest.findUniqueOrThrow({ where: { id: leaveId } })).status).toBe("PENDING");
    expect((await db.approvalRequest.findUniqueOrThrow({ where: { id: overtimeId } })).status).toBe("PENDING");
    expect((await db.attendanceDay.findFirstOrThrow({ where: { companyId, employeeId, date: date("2025-02-27") } })).absenceKind).toBeNull();
  });

  it("refuses approval during an overlapping writer, then detects the committed changed attendance", async () => {
    await duringLock(tryPayrollMutationLock, async tx => {
      await tx.attendanceDay.updateMany({ where: { companyId, employeeId, date: date("2025-03-03") }, data: { status: "OFF" } });
    }, async()=>{
      expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: false, error: PAYROLL_BUSY_MESSAGE });
      expect((await db.payrollRun.findUniqueOrThrow({ where: { id: runId } })).status).toBe("REVIEW");
    });
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: false, error: "Attendance changed after the calculation. Recalculate before approving" });
    expect(await recalculatePayrollRunAction(runId)).toMatchObject({ ok: true });
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: true });
  });

  it("rejects covered changes inside an approved stored cutoff even when dates are in the preceding calendar month", async()=>{
    expect(await settle("2025-02-27")).toMatchObject({ done: 0, failed: ["PERIOD_CLOSED"] });
    expect(await submitLeave("2025-02-28")).toMatchObject({ ok: false, code: "PERIOD_CLOSED" });
    expect(await approveLeaveRequest(leaveActor(), leaveId)).toMatchObject({ ok: false, error: expect.stringContaining("approved or locked") });
    expect(await decideOT()).toEqual({ ok: false, error: "PERIOD_CLOSED" });
    // A pending (unpaid) OT may still be rejected to clear the queue.
    expect(await decideOT("REJECTED")).toMatchObject({ ok: true, outcome: "REJECTED" });
    expect((await db.attendanceDay.findFirstOrThrow({ where: { companyId, employeeId, date: date("2025-02-27") } })).absenceKind).toBeNull();
  });
  it("blocks salary and insurance writers while payroll is calculating, then refuses stale pay until recalculated", async () => {
    const profile = await db.payrollProfile.findFirstOrThrow({ where: { companyId, employeeId } });
    const statutory = form({ insuranceEnabled: "on", insuranceEmployeeRate: "10", insuranceEmployerRate: "18", insuranceMinWage: "2000", insuranceMaxWage: "20000", taxExemption: "20000", martyrsRate: "0.05", enrollAll: "on" });
    const current = await db.companySettings.findUniqueOrThrow({ where: { companyId } });
    await duringLock(tryPayrollMutationLock, async () => {}, async () => {
      expect(await updatePayrollProfileAction(profile.id, { baseSalary: 7500 })).toMatchObject({ ok: false, error: PAYROLL_BUSY_MESSAGE });
      expect(await deactivatePayrollProfileAction(profile.id)).toMatchObject({ ok: false, error: PAYROLL_BUSY_MESSAGE });
      expect(await saveStatutoryConfigAction(null, statutory)).toMatchObject({ ok: false, error: "BUSY" });
    });
    expect(await db.payrollProfile.findUniqueOrThrow({ where: { id: profile.id } })).toMatchObject({ baseSalary: profile.baseSalary, active: true, insuranceEnrolled: profile.insuranceEnrolled });
    expect((await db.companySettings.findUniqueOrThrow({ where: { companyId } })).statutoryConfig).toBe(current.statutoryConfig);
    expect(await reopenPayrollRunAction(runId)).toMatchObject({ ok: true });
    expect(await updatePayrollProfileAction(profile.id, { baseSalary: 7500 })).toMatchObject({ ok: true });
    expect(await movePayrollRunToReviewAction(runId)).toMatchObject({ ok: true });
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: false, error: expect.stringContaining("Payroll amounts changed") });
    expect(await recalculatePayrollRunAction(runId)).toMatchObject({ ok: true });
    expect(await saveStatutoryConfigAction(null, statutory)).toMatchObject({ ok: true, enrolled: 1 });
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: false, error: expect.stringContaining("Payroll amounts changed") });
    expect(await recalculatePayrollRunAction(runId)).toMatchObject({ ok: true });
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: true });
    // Legacy bypass of application barrier must not silently lock an outdated run.
    await db.payrollProfile.update({ where: { id: profile.id }, data: { active: false } });
    expect(await lockPayrollRunAction(runId)).toMatchObject({ ok: false });
    expect((await db.payrollRun.findUniqueOrThrow({ where: { id: runId } })).status).toBe("APPROVED");
    expect(await reopenPayrollRunAction(runId)).toMatchObject({ ok: true });
    expect(await movePayrollRunToReviewAction(runId)).toMatchObject({ ok: true });
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: false, error: expect.stringContaining("Payroll employee eligibility") });
    await db.payrollProfile.update({ where: { id: profile.id }, data: { active: true } });
    expect(await recalculatePayrollRunAction(runId)).toMatchObject({ ok: true });
    expect(await approvePayrollRunAction(runId)).toMatchObject({ ok: true });
  });

});

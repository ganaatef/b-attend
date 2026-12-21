/**
 * Overtime through the real server actions (local database only):
 * settings start requests from the moment they are switched on, an employee
 * asks for overtime in MANUAL mode (once per day, minimum enforced), and the
 * approvals action refuses a self-decision and lets HR decide.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { cookies } from "next/headers";
import { updateWorkPayRulesAction } from "@/app/(tenant)/settings/work-rules/actions";
import { decideRequestAction, submitRequestAction } from "@/app/(tenant)/approvals/actions";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { dayKeyFromYmd, shiftInstants } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const SECRET = "battend-overtime-runtime-secret-1234567890";
const TZ = "Africa/Cairo";
const HASH = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

let planId: string;
let companyId: string;
let ownerId: string;
let hrId: string;
let staffId: string;
let employeeId: string;
let policyId: string;

async function signIn(userId: string, role: string) {
  const token = await new SignJWT({ kind: "tenant", role, tenantId: companyId, sub: userId, name: role, email: `${role}-${suffix}@ot.test`, sessionVersion: 1 })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(SECRET));
  vi.mocked(cookies).mockResolvedValue({
    get: vi.fn((name: string) => (name === "battend_session" ? { name, value: token } : undefined)),
    set: vi.fn(),
    delete: vi.fn(),
  } as never);
}

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const payRules = (mode: string) =>
  form({
    overtimeEnabled: "true",
    requireApprovalOvertime: "true",
    overtimeMinMinutes: "30",
    dayOvertimeRate: "1.35",
    nightOvertimeRate: "1.7",
    restDayWorkRate: "2",
    restDayCompensation: "NONE",
    holidayWorkRate: "2",
    holidayCompensation: "NONE",
    overtimeRequestMode: mode,
    overtimeApproverLevel: "HR",
  });

async function workedShift(ymd: string, clockOut: string) {
  const { expectedStart, expectedEnd } = shiftInstants(ymd, "18:00", "22:00", TZ);
  const schedule = await db.schedule.create({ data: { companyId, employeeId, date: dayKeyFromYmd(ymd), shiftPolicyId: policyId, expectedStart, expectedEnd } });
  await db.punch.createMany({
    data: [
      { companyId, employeeId, scheduleId: schedule.id, type: "CLOCK_IN", timestamp: expectedStart, status: "ACCEPTED" },
      { companyId, employeeId, scheduleId: schedule.id, type: "CLOCK_OUT", timestamp: shiftInstants(ymd, clockOut, clockOut, TZ).expectedStart, status: "ACCEPTED" },
    ],
  });
  await recalculateAttendanceDay({ employeeId, date: dayKeyFromYmd(ymd), timeZone: TZ });
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  const plan = await db.plan.create({ data: { slug: `ot-plan-${suffix}`, name: "OT plan", priceMonthly: 1, priceAnnual: 10, maxBranches: 5, maxEmployees: 50, maxManagers: 5, maxKiosks: 1, isActive: true } });
  planId = plan.id;
  const tenant = await db.tenant.create({ data: { name: "OT manual", slug: `ot-manual-${suffix}`, ownerEmail: `o-${suffix}@ot.test`, ownerName: "O", ownerPhone: "+201000000001", status: "ACTIVE" } });
  companyId = tenant.id;
  const now = new Date();
  await db.subscription.create({ data: { tenantId: companyId, planId, status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodStart: now, currentPeriodEnd: new Date(now.getTime() + 30 * 86400_000), monthlyAmount: 1, annualAmount: 10 } });
  await db.companySettings.create({ data: { companyId, timezone: TZ } });
  policyId = (await db.shiftPolicy.create({ data: { companyId, name: "Evening", startTime: "18:00", endTime: "22:00", overtimeStartsAfterMinutes: 240 } })).id;
  employeeId = (await db.employee.create({ data: { companyId, employeeCode: `M-${suffix}`, fullName: "Manual Staff", status: "ACTIVE" } })).id;
  ownerId = (await db.user.create({ data: { companyId, name: "Owner", email: `owner-${suffix}@ot.test`, passwordHash: HASH, role: "COMPANY_OWNER" } })).id;
  hrId = (await db.user.create({ data: { companyId, name: "HR", email: `hr-${suffix}@ot.test`, passwordHash: HASH, role: "HR_ADMIN" } })).id;
  staffId = (await db.user.create({ data: { companyId, name: "Staff", email: `staff-${suffix}@ot.test`, passwordHash: HASH, role: "EMPLOYEE", employeeId } })).id;
  await db.employee.update({ where: { id: employeeId }, data: { userId: staffId } });
});

afterAll(async () => {
  await db.notification.deleteMany({ where: { companyId } });
  await db.auditLog.deleteMany({ where: { companyId } });
  await db.approvalRequest.deleteMany({ where: { companyId } });
  await db.attendanceDay.deleteMany({ where: { companyId } });
  await db.punch.deleteMany({ where: { companyId } });
  await db.schedule.deleteMany({ where: { companyId } });
  await db.user.deleteMany({ where: { companyId } });
  await db.employee.deleteMany({ where: { companyId } });
  await db.shiftPolicy.deleteMany({ where: { companyId } });
  await db.companySettings.deleteMany({ where: { companyId } });
  await db.subscription.deleteMany({ where: { tenantId: companyId } });
  await db.tenant.delete({ where: { id: companyId } });
  await db.plan.delete({ where: { id: planId } });
  await db.$disconnect();
  vi.unstubAllEnvs();
});

describe("settings", () => {
  it("starts requests when switched on and keeps that start on later saves", async () => {
    await workedShift("2026-10-05", "22:50"); // before switching on
    await signIn(ownerId, "COMPANY_OWNER");
    const before = new Date();
    expect(await updateWorkPayRulesAction({ ok: false }, payRules("MANUAL"))).toEqual({ ok: true });
    const first = await db.companySettings.findUniqueOrThrow({ where: { companyId } });
    expect(first.overtimeRequestMode).toBe("MANUAL");
    expect(first.overtimeApproverLevel).toBe("HR");
    expect(first.overtimeRequestsFrom!.getTime()).toBeGreaterThanOrEqual(before.getTime() - 1000);
    expect(await updateWorkPayRulesAction({ ok: false }, payRules("MANUAL"))).toEqual({ ok: true });
    const second = await db.companySettings.findUniqueOrThrow({ where: { companyId } });
    expect(second.overtimeRequestsFrom!.toISOString()).toBe(first.overtimeRequestsFrom!.toISOString());
    // Requests started now: move the start back for the synthetic December shifts below.
    await db.companySettings.update({ where: { companyId }, data: { overtimeRequestsFrom: new Date("2026-11-01T00:00:00Z") } });
  });

  it("an employee cannot ask for overtime on a shift before requests started", async () => {
    await signIn(staffId, "EMPLOYEE");
    const result = await submitRequestAction(null, form({ type: "OVERTIME", employeeId, date: "2026-10-05", reason: "Stayed for stock count" }));
    expect(result).toMatchObject({ ok: false, errorCode: "OVERTIME_NO_DAY" });
  });
});

describe("manual mode", () => {
  it("lets the employee ask once per day, with the day's minutes", async () => {
    await workedShift("2026-11-20", "22:45");
    await signIn(staffId, "EMPLOYEE");
    const ok = await submitRequestAction(null, form({ type: "OVERTIME", employeeId, date: "2026-11-20", reason: "Closing inventory" }));
    expect(ok).toEqual({ ok: true });
    const again = await submitRequestAction(null, form({ type: "OVERTIME", employeeId, date: "2026-11-20", reason: "Closing inventory" }));
    expect(again).toMatchObject({ ok: false, errorCode: "OVERTIME_DUPLICATE" });
    const requests = await db.approvalRequest.findMany({ where: { companyId, type: "OVERTIME", date: dayKeyFromYmd("2026-11-20") } });
    expect(requests).toHaveLength(1);
    expect(requests[0].proposedMinutes).toBe(45);
    expect(JSON.parse(requests[0].requestedData!).source).toBe("MANUAL");
    // HR level: HR is notified, the owner too (company-wide); never the employee.
    const notified = (await db.notification.findMany({ where: { companyId, link: `/approvals/${requests[0].id}` } })).map((n) => n.userId);
    expect(notified).toContain(hrId);
    expect(notified).not.toContain(staffId);
  });

  it("refuses a request under the minimum", async () => {
    await workedShift("2026-11-21", "22:15");
    await signIn(staffId, "EMPLOYEE");
    const result = await submitRequestAction(null, form({ type: "OVERTIME", employeeId, date: "2026-11-21", reason: "Fifteen minutes" }));
    expect(result).toMatchObject({ ok: false, errorCode: "OVERTIME_BELOW_MINIMUM" });
  });

  it("no automatic request in manual mode", async () => {
    expect(await db.approvalRequest.count({ where: { companyId, type: "OVERTIME", date: dayKeyFromYmd("2026-11-21") } })).toBe(0);
  });

  it("the employee cannot decide their own request; HR can, and rejection needs a reason", async () => {
    const request = await db.approvalRequest.findFirstOrThrow({ where: { companyId, type: "OVERTIME", date: dayKeyFromYmd("2026-11-20") } });
    await signIn(staffId, "EMPLOYEE");
    const own = await decideRequestAction(null, form({ requestId: request.id, decision: "APPROVED" }));
    expect(own).toMatchObject({ ok: false, errorCode: "OWN_REQUEST" });

    await signIn(hrId, "HR_ADMIN");
    const noReason = await decideRequestAction(null, form({ requestId: request.id, decision: "REJECTED" }));
    expect(noReason).toMatchObject({ ok: false, errorCode: "REASON_REQUIRED" });
    const approved = await decideRequestAction(null, form({ requestId: request.id, decision: "APPROVED", managerNotes: "OK for inventory" }));
    expect(approved).toEqual({ ok: true });
    const after = await db.approvalRequest.findUniqueOrThrow({ where: { id: request.id } });
    expect(after).toMatchObject({ status: "APPROVED", approvedById: hrId, approvedMinutes: 45 });
  });
});

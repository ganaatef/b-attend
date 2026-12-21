/**
 * Staff app routes on synthetic data: "Follow your month" counters and
 * money visibility, and asking for overtime from the app.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PrismaClient } from "@prisma/client";
import { GET as getMonth } from "@/app/api/mobile/month/route";
import { GET as getOvertime, POST as postOvertime } from "@/app/api/mobile/overtime/route";
import { createMobileSessionToken } from "@/lib/auth/session";
import { dayKeyFromYmd, shiftInstants } from "@/lib/time/tenant-time";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";

const SECRET = "battend-test-secret-1234567890-abcdefgh";
const HASH = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const TZ = "Africa/Cairo";
const db = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
let companyId: string;
let employeeId: string;
let branchId: string;
let policyId: string;
let token: string;
let planId: string | null = null;

const call = (handler: (r: NextRequest) => Promise<Response>, path: string, body?: unknown) =>
  handler(new NextRequest(`http://localhost${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }));

async function shift(ymd: string, inAt: string, outAt: string) {
  const { expectedStart, expectedEnd } = shiftInstants(ymd, "09:00", "17:00", TZ);
  const schedule = await db.schedule.create({ data: { companyId, employeeId, branchId, date: dayKeyFromYmd(ymd), shiftPolicyId: policyId, expectedStart, expectedEnd } });
  await db.punch.create({ data: { companyId, employeeId, branchId, scheduleId: schedule.id, type: "CLOCK_IN", timestamp: shiftInstants(ymd, inAt, inAt, TZ).expectedStart, status: "ACCEPTED" } });
  await db.punch.create({ data: { companyId, employeeId, branchId, scheduleId: schedule.id, type: "CLOCK_OUT", timestamp: shiftInstants(ymd, outAt, outAt, TZ).expectedStart, status: "ACCEPTED" } });
  await recalculateAttendanceDay({ employeeId, date: dayKeyFromYmd(ymd), timeZone: TZ });
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  const plan = await db.plan.findFirst({ where: { isActive: true } }) ?? await db.plan.create({ data: { slug: `p-${suffix}`, name: "P", priceMonthly: 0, maxBranches: 5, maxEmployees: 50, isActive: true } });
  if (plan.slug === `p-${suffix}`) planId = plan.id;
  companyId = (await db.tenant.create({
    data: { name: "app", slug: `app-${suffix}`, ownerEmail: `o-${suffix}@app.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" },
  })).id;
  await db.subscription.create({ data: { tenantId: companyId, planId: plan.id, status: "ACTIVE", currentPeriodStart: new Date("2026-01-01"), currentPeriodEnd: new Date("2030-01-01") } });
  await db.companySettings.create({
    data: { companyId, timezone: TZ, overtimeMinMinutes: 30, overtimeRequestMode: "MANUAL", overtimeApproverLevel: "BRANCH", overtimeRequestsFrom: new Date("2026-01-01T00:00:00Z"), showPayslipsToEmployees: false },
  });
  branchId = (await db.branch.create({ data: { companyId, name: "Main", code: `A-${suffix}`, status: "ACTIVE" } })).id;
  policyId = (await db.shiftPolicy.create({ data: { companyId, name: "Day", startTime: "09:00", endTime: "17:00", overtimeStartsAfterMinutes: 480 } })).id;
  employeeId = (await db.employee.create({ data: { companyId, employeeCode: `A-${suffix}`, fullName: "App User", branchId, status: "ACTIVE" } })).id;
  const userId = (await db.user.create({ data: { companyId, name: "App User", email: `u-${suffix}@app.test`, passwordHash: HASH, role: "EMPLOYEE", status: "ACTIVE", employeeId } })).id;
  await db.employee.update({ where: { id: employeeId }, data: { userId } });
  await db.payrollProfile.create({ data: { companyId, employeeId, baseSalary: 6000 } });
  token = await createMobileSessionToken({ sub: userId, kind: "tenant", role: "EMPLOYEE", tenantId: companyId, name: "App User", email: `u-${suffix}@app.test` });

  await shift("2026-02-02", "09:00", "17:45");
  await shift("2026-02-03", "09:25", "17:00");
  await db.attendanceDay.create({ data: { companyId, employeeId, date: dayKeyFromYmd("2026-02-04"), status: "ABSENT" } });
  await db.attendanceRule.create({ data: { companyId, kind: "PENALTY", trigger: "LATE", minMinutes: 15, fromOccurrence: 1, value: 0.25, active: true, effectiveFrom: dayKeyFromYmd("2026-02-01") } });
});

afterAll(async () => {
  if (companyId) {
    for (const model of ["notification", "auditLog", "approvalRequest", "attendanceRule", "attendanceDay", "punch", "schedule", "payrollProfile", "user", "employee", "shiftPolicy", "branch", "companySettings"] as const) {
      await (db[model] as unknown as { deleteMany: (a: object) => Promise<unknown> }).deleteMany({ where: { companyId } });
    }
    await db.subscription.deleteMany({ where: { tenantId: companyId } });
    await db.tenant.delete({ where: { id: companyId } });
  }
  if (planId) await db.plan.delete({ where: { id: planId } });
  await db.$disconnect();
});

describe("follow your month", () => {
  it("counts attendance, absence, penalties and overtime without showing money", async () => {
    const response = await call(getMonth, "/api/mobile/month?month=2026-02");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.showMoney).toBe(false);
    expect(body.tiles.attendance.days).toBe(2);
    expect(body.tiles.absence.days).toBe(1);
    expect(body.tiles.penalties.count).toBe(1);
    expect(body.tiles.penalties.items[0]).toMatchObject({ trigger: "LATE", minutes: 25, amount: null });
    expect(body.tiles.deductions.amount).toBeNull();
    expect(body.tiles.overtime).toMatchObject({ approvedMinutes: 0, pendingMinutes: 0, requestsActive: true });
    expect(body.expectedPay).toBeNull();
  });

  it("shows amounts and expected pay once the company lets employees see payslips", async () => {
    await db.companySettings.update({ where: { companyId }, data: { showPayslipsToEmployees: true } });
    const body = await (await call(getMonth, "/api/mobile/month?month=2026-02")).json();
    expect(body.showMoney).toBe(true);
    expect(body.tiles.penalties.items[0].amount).toBe(50);
    expect(body.expectedPay.ruleDeductions).toBe(50);
    expect(body.expectedPay.absenceDeduction).toBe(200);
    expect(body.tiles.deductions.amount).toBe(250);
  });

  it("refuses a future month", async () => {
    expect((await call(getMonth, "/api/mobile/month?month=2099-01")).status).toBe(400);
  });
});

describe("overtime from the app", () => {
  it("lists the day that can still be asked for, then asks once", async () => {
    const list = await (await call(getOvertime, "/api/mobile/overtime")).json();
    expect(list.policy).toMatchObject({ active: true, mode: "MANUAL", minMinutes: 30 });
    // 2 Feb is older than 14 days relative to the real today, so it is not offered;
    // asking for it directly still works.
    const created = await call(postOvertime, "/api/mobile/overtime", { date: "2026-02-02", reason: "Closing stock" });
    expect(created.status).toBe(201);
    expect((await created.json()).minutes).toBe(45);
    const dup = await call(postOvertime, "/api/mobile/overtime", { date: "2026-02-02", reason: "Again" });
    expect(dup.status).toBe(409);
    const after = await (await call(getOvertime, "/api/mobile/overtime")).json();
    expect(after.requests[0]).toMatchObject({ date: "2026-02-02", status: "PENDING", waitingFor: "MANAGER", proposedMinutes: 45 });
  });

  it("refuses a day without enough overtime and a bad body", async () => {
    expect((await call(postOvertime, "/api/mobile/overtime", { date: "2026-02-03", reason: "x yz" })).status).toBe(422);
    expect((await call(postOvertime, "/api/mobile/overtime", { date: "2026-02-03" })).status).toBe(400);
  });

  it("refuses without a token", async () => {
    const response = await getOvertime(new NextRequest("http://localhost/api/mobile/overtime"));
    expect(response.status).toBe(401);
  });
});

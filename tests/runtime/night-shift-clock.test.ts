import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { cookies } from "next/headers";
import { clockAction } from "@/app/(tenant)/clock/actions";
import { addDaysYmd, dayKeyFromYmd, shiftInstants, tenantYmd, zonedDateTime } from "@/lib/time/tenant-time";

const db = new PrismaClient();
const SECRET = "battend-night-shift-runtime-secret-12345678";
const PASSWORD_HASH_FIXTURE = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";

let tenantId: string;
let planId: string;
let ownerUserId: string;
let employeeId: string;
let scheduleId: string;
let shiftYmd: string;

function mockCookie(value: string) {
  vi.mocked(cookies).mockResolvedValue({
    get: vi.fn((name: string) => (name === "battend_session" ? { name, value } : undefined)),
    set: vi.fn(),
    delete: vi.fn(),
  } as any);
}

async function signOwnerSession() {
  return new SignJWT({
    kind: "tenant",
    role: "COMPANY_OWNER",
    tenantId,
    sub: ownerUserId,
    name: "Night Owner",
    email: "owner@night-shift.test",
    sessionVersion: 1,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(SECRET));
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const plan = await db.plan.create({
    data: {
      slug: `night-shift-${unique}`,
      name: "Night Shift Runtime Plan",
      priceMonthly: 1,
      priceAnnual: 10,
      maxBranches: 10,
      maxEmployees: 100,
      maxManagers: 20,
      maxKiosks: 10,
      isActive: true,
    },
  });
  planId = plan.id;

  const tenant = await db.tenant.create({
    data: {
      name: "Night Shift Runtime Tenant",
      slug: `night-shift-tenant-${unique}`,
      ownerEmail: `owner-${unique}@night-shift.test`,
      ownerName: "Night Owner",
      ownerPhone: "+201000000078",
      status: "ACTIVE",
    },
  });
  tenantId = tenant.id;

  const now = new Date();
  await db.subscription.create({
    data: {
      tenantId,
      planId,
      status: "ACTIVE",
      billingCycle: "MONTHLY",
      currentPeriodStart: now,
      currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      monthlyAmount: 1,
      annualAmount: 10,
    },
  });

  const owner = await db.user.create({
    data: {
      companyId: tenantId,
      email: `owner-${unique}@night-shift.test`,
      passwordHash: PASSWORD_HASH_FIXTURE,
      name: "Night Owner",
      role: "COMPANY_OWNER",
      status: "ACTIVE",
    },
  });
  ownerUserId = owner.id;

  const branch = await db.branch.create({
    data: {
      companyId: tenantId,
      name: "Night Shift Branch",
      code: `NS-${unique}`,
      latitude: 30.0444,
      longitude: 31.2357,
      geofenceRadius: 150,
      status: "ACTIVE",
    },
  });

  const employee = await db.employee.create({
    data: {
      companyId: tenantId,
      employeeCode: `NSE-${unique}`,
      fullName: "Night Shift Employee",
      branchId: branch.id,
      status: "ACTIVE",
    },
  });
  employeeId = employee.id;

  // A 22:00–06:00 night shift starting tomorrow (Cairo date).
  shiftYmd = addDaysYmd(tenantYmd(new Date(), "Africa/Cairo"), 1);
  const policy = await db.shiftPolicy.create({
    data: { companyId: tenantId, name: "Night", startTime: "22:00", endTime: "06:00", lateGraceMinutes: 0, earlyLeaveGraceMinutes: 0 },
  });
  const { expectedStart, expectedEnd } = shiftInstants(shiftYmd, "22:00", "06:00", "Africa/Cairo");
  const schedule = await db.schedule.create({
    data: { companyId: tenantId, employeeId, branchId: branch.id, date: dayKeyFromYmd(shiftYmd), shiftPolicyId: policy.id, expectedStart, expectedEnd, status: "SCHEDULED" },
  });
  scheduleId = schedule.id;

  await db.companySettings.create({
    data: {
      companyId: tenantId,
      timezone: "Africa/Cairo",
      requireApprovalOutsideGeofence: true,
      trustReviewBelow: 0,
      trustRejectBelow: 0,
      trustBlockCriticalRisk: false,
    },
  });
});

afterAll(async () => {
  await db.auditLog.deleteMany({ where: { companyId: tenantId } });
  await db.approvalRequest.deleteMany({ where: { companyId: tenantId } });
  await db.attendanceDay.deleteMany({ where: { companyId: tenantId } });
  await db.attendanceTrustAssessment.deleteMany({ where: { companyId: tenantId } });
  await db.punch.deleteMany({ where: { companyId: tenantId } });
  await db.schedule.deleteMany({ where: { companyId: tenantId } });
  await db.shiftPolicy.deleteMany({ where: { companyId: tenantId } });
  await db.employee.deleteMany({ where: { companyId: tenantId } });
  await db.branch.deleteMany({ where: { companyId: tenantId } });
  await db.companySettings.deleteMany({ where: { companyId: tenantId } });
  await db.user.deleteMany({ where: { companyId: tenantId } });
  await db.subscription.delete({ where: { tenantId } });
  await db.tenant.delete({ where: { id: tenantId } });
  await db.plan.delete({ where: { id: planId } });
  await db.$disconnect();
});

async function clockAt(ymd: string, hm: string, type: "CLOCK_IN" | "CLOCK_OUT") {
  vi.setSystemTime(zonedDateTime(ymd, hm, "Africa/Cairo"));
  mockCookie(await signOwnerSession());
  const form = new FormData();
  form.set("employeeId", employeeId);
  form.set("type", type);
  form.set("latitude", "30.0444");
  form.set("longitude", "31.2357");
  form.set("accuracyMeters", "8");
  form.set("source", "MOBILE_WEB");
  return clockAction({}, form);
}

describe("night shift across midnight (server in any zone, tenant in Cairo)", () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it("clocks in at 21:58, clocks out at 06:02 next day, and completes the day it started", async () => {
    const nextYmd = addDaysYmd(shiftYmd, 1);

    const clockIn = await clockAt(shiftYmd, "21:58", "CLOCK_IN");
    expect(clockIn.ok).toBe(true);
    expect(clockIn.status).toBe("ACCEPTED");

    const again = await clockAt(shiftYmd, "23:30", "CLOCK_IN");
    expect(again.ok).toBe(false);

    const clockOut = await clockAt(nextYmd, "06:02", "CLOCK_OUT");
    expect(clockOut.ok).toBe(true);

    const punches = await db.punch.findMany({ where: { companyId: tenantId }, orderBy: { timestamp: "asc" } });
    expect(punches.map((p) => p.scheduleId)).toEqual([scheduleId, scheduleId]);

    const days = await db.attendanceDay.findMany({ where: { companyId: tenantId } });
    expect(days).toHaveLength(1);
    const day = days[0];
    expect(day.date.toISOString()).toBe(`${shiftYmd}T00:00:00.000Z`);
    expect(day.actualClockIn?.toISOString()).toBe(zonedDateTime(shiftYmd, "21:58", "Africa/Cairo").toISOString());
    expect(day.actualClockOut?.toISOString()).toBe(zonedDateTime(nextYmd, "06:02", "Africa/Cairo").toISOString());
    expect(day.lateMinutes).toBe(0);
    expect(day.earlyLeaveMinutes).toBe(0);
    expect(day.workedMinutes).toBe(8 * 60 + 4);
    expect(day.status).not.toBe("MISSING_CLOCK_OUT");
  });

  it("refuses a second clock-out with no open clock-in", async () => {
    const result = await clockAt(addDaysYmd(shiftYmd, 1), "06:10", "CLOCK_OUT");
    expect(result.ok).toBe(false);
  });
});

/**
 * Runtime tests — offline clock-in from the staff app: the punch is saved at
 * the moment it was made on the phone, always goes to manager review, and is
 * refused when too old, in the future, or out of order.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { POST as mobileClock } from "@/app/api/mobile/clock/route";
import { createMobileSessionToken } from "@/lib/auth/session";

const SECRET = "battend-offline-punch-runtime-secret-1234567890";
const db = new PrismaClient();
const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const mail = (n: string) => `${n}-${unique}@offline.test`;
const HERE = { latitude: 30.0444, longitude: 31.2357 };

let planId: string;
let tenantId: string;
let employeeId: string;
let token: string;

function clock(type: "CLOCK_IN" | "CLOCK_OUT", offlineCapturedAt?: Date, key = crypto.randomUUID()) {
  const body = { type, ...HERE, accuracyMeters: 8, idempotencyKey: key, ...(offlineCapturedAt ? { offlineCapturedAt: offlineCapturedAt.toISOString() } : {}) };
  return mobileClock(new NextRequest("http://localhost/api/mobile/clock", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  planId = (await db.plan.create({ data: { slug: `offline-${unique}`, name: "Offline", priceMonthly: 1, priceAnnual: 10, maxBranches: 5, maxEmployees: 10, maxManagers: 5, maxKiosks: 1, isActive: true } })).id;
  tenantId = (await db.tenant.create({ data: { name: "Offline Co", slug: `offline-${unique}`, ownerEmail: mail("owner"), ownerName: "Owner", ownerPhone: "+201000000555", status: "ACTIVE" } })).id;
  const now = new Date();
  await db.subscription.create({ data: { tenantId, planId, status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodStart: now, currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000), monthlyAmount: 1, annualAmount: 10 } });
  await db.companySettings.create({ data: { companyId: tenantId, timezone: "Africa/Cairo", allowNoScheduleClockIn: true } });
  const branchId = (await db.branch.create({ data: { companyId: tenantId, name: "Main", code: `M-${unique}`, ...HERE, geofenceRadius: 150, status: "ACTIVE" } })).id;
  const policyId = (await db.shiftPolicy.create({ data: { companyId: tenantId, name: "Open", startTime: "09:00", endTime: "17:00", weekendDays: "", allowNoScheduleClockIn: true } })).id;
  employeeId = (await db.employee.create({ data: { companyId: tenantId, employeeCode: `OFF-${unique}`, fullName: "Offline Worker", status: "ACTIVE", branchId, weeklyDaysOff: "", defaultShiftPolicyId: policyId } })).id;
  const user = await db.user.create({ data: { companyId: tenantId, email: mail("w"), passwordHash: "x".repeat(60), name: "W", role: "EMPLOYEE", status: "ACTIVE", employeeId } });
  await db.employee.update({ where: { id: employeeId }, data: { userId: user.id } });
  token = await createMobileSessionToken({ sub: user.id, kind: "tenant", role: "EMPLOYEE", tenantId, name: "W", email: mail("w") });
});

afterAll(async () => {
  if (tenantId) {
    await db.auditLog.deleteMany({ where: { companyId: tenantId } });
    await db.approvalRequest.deleteMany({ where: { companyId: tenantId } });
    await db.punch.deleteMany({ where: { companyId: tenantId } });
    await db.attendanceDay.deleteMany({ where: { companyId: tenantId } });
    await db.user.deleteMany({ where: { companyId: tenantId } });
    await db.employee.deleteMany({ where: { companyId: tenantId } });
    await db.tenant.delete({ where: { id: tenantId } });
  }
  if (planId) await db.plan.delete({ where: { id: planId } });
  await db.$disconnect();
});

describe("offline punches", () => {
  it("refuses a time in the future or older than 24 hours", async () => {
    expect((await clock("CLOCK_IN", new Date(Date.now() + 10 * 60_000))).status).toBe(422);
    const old = await clock("CLOCK_IN", new Date(Date.now() - 25 * 3_600_000));
    expect(old.status).toBe(422);
    expect((await old.json()).error).toBe("OFFLINE_TOO_OLD");
  });

  it("saves the punch at the phone's time and sends it to review", async () => {
    const capturedAt = new Date(Date.now() - 40 * 60_000);
    const key = crypto.randomUUID();
    const res = await clock("CLOCK_IN", capturedAt, key);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.offline).toBe(true);
    expect(body.status).toBe("NEEDS_APPROVAL");
    const punch = await db.punch.findUniqueOrThrow({ where: { id: body.id } });
    expect(punch.timestamp.toISOString()).toBe(capturedAt.toISOString());
    const review = await db.approvalRequest.findFirstOrThrow({ where: { relatedPunchId: punch.id } });
    expect(review.reason).toContain("دون اتصال");
    // Sending the same queued punch again (retry after a dropped reply) is a replay, not a second punch.
    const again = await clock("CLOCK_IN", capturedAt, key);
    expect((await again.json()).idempotentReplay).toBe(true);
    expect(await db.punch.count({ where: { employeeId } })).toBe(1);
  });

  it("refuses an offline punch older than one already recorded", async () => {
    const online = await clock("CLOCK_OUT");
    expect(online.status).toBe(201);
    const stale = await clock("CLOCK_OUT", new Date(Date.now() - 10 * 60_000));
    expect(stale.status).toBe(409);
    expect((await stale.json()).error).toBe("OFFLINE_OUT_OF_ORDER");
  });
});

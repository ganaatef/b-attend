/** The staff-app home gets the branch areas where the clock button may show. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PrismaClient } from "@prisma/client";
import { GET as getDashboard } from "@/app/api/mobile/dashboard/route";
import { createMobileSessionToken } from "@/lib/auth/session";

const db = new PrismaClient();
const HASH = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
let companyId: string;
let employeeId: string;
let token: string;
let planId: string | null = null;

const dashboard = async () =>
  (await getDashboard(new NextRequest("http://localhost/api/mobile/dashboard", { headers: { authorization: `Bearer ${token}` } }))).json();

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", "battend-test-secret-1234567890-abcdefgh");
  const plan = await db.plan.findFirst({ where: { isActive: true } }) ?? await db.plan.create({ data: { slug: `z-${suffix}`, name: "Z", priceMonthly: 0, maxBranches: 5, maxEmployees: 50, isActive: true } });
  if (plan.slug === `z-${suffix}`) planId = plan.id;
  companyId = (await db.tenant.create({ data: { name: "zones", slug: `zones-${suffix}`, ownerEmail: `o-${suffix}@z.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  await db.subscription.create({ data: { tenantId: companyId, planId: plan.id, status: "ACTIVE", currentPeriodStart: new Date("2026-01-01"), currentPeriodEnd: new Date("2030-01-01") } });
  await db.companySettings.create({ data: { companyId, timezone: "Africa/Cairo" } });
  const own = await db.branch.create({ data: { companyId, name: "Own", code: `Z1-${suffix}`, status: "ACTIVE", latitude: 30.0444, longitude: 31.2357, geofenceRadius: 250 } });
  await db.branch.create({ data: { companyId, name: "Other", code: `Z2-${suffix}`, status: "ACTIVE", latitude: 30.1, longitude: 31.3, geofenceRadius: 100 } });
  employeeId = (await db.employee.create({ data: { companyId, employeeCode: `Z-${suffix}`, fullName: "Zone", branchId: own.id, status: "ACTIVE" } })).id;
  const u = await db.user.create({ data: { companyId, name: "Zone", email: `z-${suffix}@z.test`, passwordHash: HASH, role: "EMPLOYEE", status: "ACTIVE", employeeId } });
  await db.employee.update({ where: { id: employeeId }, data: { userId: u.id } });
  token = await createMobileSessionToken({ sub: u.id, kind: "tenant", role: "EMPLOYEE", tenantId: companyId, name: "Zone", email: `z-${suffix}@z.test` });
});

afterAll(async () => {
  if (companyId) {
    for (const model of ["missionRequest", "user", "employee", "branch", "companySettings"] as const) {
      await (db[model] as unknown as { deleteMany: (a: object) => Promise<unknown> }).deleteMany({ where: { companyId } });
    }
    await db.subscription.deleteMany({ where: { tenantId: companyId } });
    await db.tenant.delete({ where: { id: companyId } });
  }
  if (planId) await db.plan.delete({ where: { id: planId } });
  await db.$disconnect();
});

describe("clock zones on the staff-app home", () => {
  it("a regular employee gets only their own branch area", async () => {
    const body = await dashboard();
    expect(body.clockZones).toEqual([{ branchId: expect.any(String), name: "Own", latitude: 30.0444, longitude: 31.2357, radiusMeters: 250 }]);
  });

  it("an employee allowed at any branch gets every branch with a location", async () => {
    await db.employee.update({ where: { id: employeeId }, data: { canClockAtAnyBranch: true } });
    const body = await dashboard();
    expect(body.clockZones.map((z: { name: string }) => z.name).sort()).toEqual(["Other", "Own"]);
    await db.employee.update({ where: { id: employeeId }, data: { canClockAtAnyBranch: false } });
  });

  it("no area when the branch has no pinned location (button always shown)", async () => {
    await db.branch.updateMany({ where: { companyId, name: "Own" }, data: { latitude: null, longitude: null } });
    expect((await dashboard()).clockZones).toEqual([]);
  });
});

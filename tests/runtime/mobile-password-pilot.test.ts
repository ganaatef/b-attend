import { afterAll, afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
const session = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/tenant", () => ({ requireActiveSubscription: async () => true }));
vi.mock("@/lib/auth/session", async original => ({
  ...await original<typeof import("@/lib/auth/session")>(), getSession: session,
}));
import { createEmployeePhoneAccount, resetEmployeeMobilePilotPassword } from "@/app/(tenant)/access/mobile-phone-actions";
import { POST as login } from "@/app/api/mobile/auth/login/route";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { hashPassword } from "@/lib/auth/password";
const db = new PrismaClient();
let companyId: string;
const request = (body: Record<string, string>) => login(new NextRequest("http://localhost/api/mobile/auth/login", { method: "POST", body: JSON.stringify(body) }));
const mobile = (token: string) => requireMobileEmployee(new NextRequest("http://localhost/api/mobile/dashboard", { headers: { authorization: "Bearer " + token } }));
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  if (companyId) {
    await db.auditLog.deleteMany({ where: { companyId } });
    await db.tenant.deleteMany({ where: { id: companyId } });
  }
  await db.$disconnect();
});
it("requires first-login rotation, prevents replay, and lets only the right owner reset without email/SMS", async () => {
  vi.stubEnv("SESSION_SECRET", "local-test-mobile-pilot-secret-only-2026");
  vi.stubEnv("MOBILE_PHONE_LOGIN_ENABLED", "false");
  vi.stubEnv("MOBILE_PHONE_PASSWORD_PILOT", "true");
  const suffix = randomUUID(), email = suffix + "@example.com";
  companyId = (await db.tenant.create({ data: { slug: "qa-password-" + suffix, name: "QA Password Pilot",
    status: "ACTIVE", ownerName: "Test", ownerEmail: email, ownerPhone: "00000000000" } })).id;
  const owner = await db.user.create({ data: { companyId, name: "Test owner", email, passwordHash: "not-used", role: "COMPANY_OWNER" } });
  const worker = await db.employee.create({ data: { companyId, employeeCode: "QA-01", fullName: "اختبار", status: "ACTIVE" } });
  const phone = "٠١٠١١١٢٢٣٩٩", password = "QA-OnlyTemp1!", next = "QA-OnlyNext4!", reset = "QA-OnlyReset7!";
  const access = { kind: "tenant", tenantId: companyId, sub: owner.id, role: owner.role, email };
  session.mockResolvedValue({ ...access, role: "HR_ADMIN" });
  expect((await createEmployeePhoneAccount(worker.id, phone, password)).ok).toBe(false);
  session.mockResolvedValue(access);
  expect((await createEmployeePhoneAccount(worker.id, phone, password)).ok).toBe(true);
  const account = await db.user.findFirstOrThrow({ where: { employeeId: worker.id } });
  expect(account).toMatchObject({ forcePasswordChange: true, mobilePhoneOnly: true, mobileLoginPhone: "+201011122399" });
  expect((await request({ phone, password: "wrong" })).status).toBe(401);
  expect(await (await request({ phone, password })).json()).toEqual({ error: "PASSWORD_CHANGE_REQUIRED" });
  expect((await request({ phone, password, newPassword: password })).status).toBe(400);
  const attempts = await Promise.all([request({ phone, password, newPassword: next }), request({ phone, password, newPassword: next })]);
  expect(attempts.map(r => r.status).sort()).toEqual([200, 401]);
  const { token } = await attempts.find(r => r.ok)!.json();
  expect((await mobile(token))?.employee.id).toBe(worker.id);
  expect((await request({ phone, password })).status).toBe(401);
  expect((await request({ phone, password: next })).status).toBe(200);
  expect((await request({ email: account.email, password: next })).status).toBe(401);
  session.mockResolvedValue({ ...access, tenantId: "other-tenant" });
  expect((await resetEmployeeMobilePilotPassword(account.id, reset)).ok).toBe(false);
  session.mockResolvedValue(access);
  expect((await resetEmployeeMobilePilotPassword(account.id, reset)).ok).toBe(true);
  expect(await mobile(token)).toBeNull();
  expect((await request({ phone, password: reset })).status).toBe(409);
  await db.user.update({ where: { id: account.id }, data: { mobilePhoneBoundAt: new Date(Date.now() - 49 * 3600_000) } });
  expect((await (await request({ phone, password: reset })).json()).error).toBe("TEMP_PASSWORD_EXPIRED");
  const legacy = await db.employee.create({ data: { companyId, employeeCode: "QA-02", fullName: "Legacy", status: "ACTIVE" } });
  const legacyEmail = "legacy-" + email;
  await db.user.create({ data: { companyId, email: legacyEmail, employeeId: legacy.id, role: "EMPLOYEE", name: "Legacy", passwordHash: await hashPassword(next) } });
  vi.stubEnv("MOBILE_PHONE_PASSWORD_PILOT", "false");
  expect((await request({ phone, password: reset })).status).toBe(401);
  expect((await request({ email: legacyEmail, password: next })).status).toBe(200);
});

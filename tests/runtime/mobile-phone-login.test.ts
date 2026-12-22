import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";

const mock = vi.hoisted(() => ({
  enabled: true,
  limit: vi.fn(),
  cooldown: vi.fn(),
  send: vi.fn(),
  confirm: vi.fn(),
  operational: vi.fn(),
  session: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ checkStrictRateLimit: mock.limit, reserveStrictCooldown: mock.cooldown }));
vi.mock("@/lib/auth/tenant", () => ({ requireActiveSubscription: mock.operational }));
vi.mock("@/lib/auth/session", async (orig) => ({
  ...await orig<typeof import("@/lib/auth/session")>(), getSession: mock.session,
}));
vi.mock("@/lib/auth/mobile-sms-provider", () => ({
  isMobilePhoneLoginEnabled: () => mock.enabled,
  sendEmployeeCode: mock.send,
  confirmEmployeeCode: mock.confirm,
  SmsProviderUnavailable: class extends Error {},
}));
import { GET as config } from "@/app/api/mobile/auth/phone/route";
import { POST as start } from "@/app/api/mobile/auth/phone/start/route";
import { POST as verify } from "@/app/api/mobile/auth/phone/verify/route";
import { POST as select } from "@/app/api/mobile/auth/phone/select/route";
import { createEmployeePhoneAccount, updateEmployeeMobileLogin } from "@/app/(tenant)/access/mobile-phone-actions";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { normalizeEgyptianMobile } from "@/lib/auth/egypt-mobile-number";

const db = new PrismaClient();
const ten: string[] = [];
const phones = ["+201011122301", "+201011122302", "+201011122303", "+201011122305", "+201011122306"];
const sid = "VE" + "b".repeat(32);
function req(path: string, body: unknown, locale = "ar") {
  return new NextRequest(`http://localhost/api/mobile/auth/phone/${path}`, {
    method: "POST", headers: { "content-type": "application/json", "accept-language": locale },
    body: JSON.stringify(body),
  });
}
function client(token: string) {
  return new NextRequest("http://localhost/api/mobile/dashboard", { headers: { authorization: `Bearer ${token}` } });
}
async function provision(i: number, phone: string | null, role: "EMPLOYEE" | "COMPANY_OWNER" = "EMPLOYEE") {
  const suffix = randomUUID();
  const t = await db.tenant.create({ data: {
    slug: `qa-phone-${i}-${suffix}`, name: `QA Phone ${i}`, nameAr: `تجربة ${i}`, ownerEmail: `owner-${suffix}@example.com`, ownerName: "QA Owner", ownerPhone: "00000000000", status: "ACTIVE",
  } });
  ten.push(t.id);
  const employee = await db.employee.create({ data: { companyId: t.id, employeeCode: "QA-01", fullName: "QA Employee", status: "ACTIVE" } });
  return db.user.create({ data: {
    companyId: t.id, name: "QA - phone", email: `user-${suffix}@example.com`, role, employeeId: employee.id,
    passwordHash: "synthetic-unused-password-hash", mobileLoginPhone: phone, mobilePhoneBoundAt: phone ? new Date() : null,
  } });
}
async function ask(phone: string) {
  const response = await start(req("start", { phone }));
  return { status: response.status, body: await response.json() };
}

beforeAll(() => {
  process.env.SESSION_SECRET = "qa-only-mobile-phone-fixture-14ced2dc68c2";
  mock.limit.mockResolvedValue({ allowed: true, remaining: 1, retryAfterMs: 0 });
  mock.cooldown.mockResolvedValue(true);
  mock.operational.mockResolvedValue(true);
  mock.send.mockResolvedValue(sid);
  mock.confirm.mockImplementation(async (_sid, _phone, code) => code === "246810");
});
afterAll(async () => {
  await db.mobilePhoneChallenge.deleteMany({ where: { phone: { in: phones } } });
  await db.auditLog.deleteMany({ where: { companyId: { in: ten } } });
  await db.tenant.deleteMany({ where: { id: { in: ten } } });
  await db.$disconnect();
});

describe("Mobile staff phone login (SMS and distributed limits mocked)", () => {
  it("accepts Egyptian local/Arabic digits, rejects landlines and non-Egyptian numbers", () => {
    expect(normalizeEgyptianMobile("٠١٠ ١١١٢ ٢٣٠١")).toBe(phones[0]);
    expect(normalizeEgyptianMobile("00201011122301")).toBe(phones[0]);
    expect(normalizeEgyptianMobile("+20255555555")).toBeNull();
    expect(normalizeEgyptianMobile("+447999999999")).toBeNull();
    expect(["+966 50 123 4567", "00971501234567", "+96550123456", "+97433123456", "+97336001234", "٠٠٩٦٨٩٢١٢٣٤٥٦"].map(normalizeEgyptianMobile)).toEqual(["+966501234567", "+971501234567", "+96550123456", "+97433123456", "+97336001234", "+96892123456"]);
    // A Gulf number without its country code is ambiguous, and landlines are not mobiles.
    expect(["0501234567", "+966112345678"].map(normalizeEgyptianMobile)).toEqual([null, null]);
  });

  it("advertises disabled and sends no SMS when unconfigured", async () => {
    mock.enabled = false;
    try {
      expect(await config().json()).toEqual({ enabled: false });
      expect((await ask(phones[0])).status).toBe(503);
      expect(mock.send).not.toHaveBeenCalled();
    } finally { mock.enabled = true; }
  });

  it("does not send SMS to unknown numbers or administrator accounts", async () => {
    const adminPhone = phones[2];
    await provision(9, adminPhone, "COMPANY_OWNER");
    const before = mock.send.mock.calls.length;
    for (const phone of [adminPhone, "+201011122304"]) {
      const response = await ask(phone);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ requestId: expect.any(String), retryAfterSeconds: 45 });
    }
    expect(mock.send.mock.calls.length).toBe(before);
  });

  it("locks sends if the shared limiter is unavailable", async () => {
    mock.limit.mockResolvedValueOnce(null);
    expect((await ask(phones[0])).status).toBe(503);
  });

  it("issues a native token only after verification, refuses replay, and invalidates it after unlink", async () => {
    const user = await provision(1, phones[0]);
    const requested = await ask(phones[0]);
    expect(requested.status).toBe(200);
    expect((await verify(req("verify", { requestId: requested.body.requestId, code: "000000" }))).status).toBe(400);
    const response = await verify(req("verify", { requestId: requested.body.requestId, code: "٢٤٦٨١٠" }));
    expect(response.status).toBe(200);
    const login = await response.json();
    expect(login.employee).toEqual({ id: user.employeeId, name: "QA Employee", arabicName: null });
    expect((await requireMobileEmployee(client(login.token)))?.user.id).toBe(user.id);
    expect((await verify(req("verify", { requestId: requested.body.requestId, code: "246810" }))).status).toBe(410);
    mock.session.mockResolvedValue({ sub: user.id, email: user.email, role: "EMPLOYEE", kind: "tenant", tenantId: user.companyId });
    expect(await updateEmployeeMobileLogin(user.id, null)).toEqual({ ok: false, error: "forbidden" });
    mock.session.mockResolvedValue({ sub: "qa-owner", email: "owner@example.com", role: "COMPANY_OWNER", kind: "tenant", tenantId: user.companyId });
    expect(await updateEmployeeMobileLogin(user.id, null)).toEqual({ ok: true });
    expect(await requireMobileEmployee(client(login.token))).toBeNull();
  });

  it("shows workspace choices only after SMS verification and consumes the choice once", async () => {
    const first = await provision(2, phones[1]);
    const last = await provision(3, phones[1]);
    const requested = await ask(phones[1]);
    expect(requested.body.workspaces).toBeUndefined();
    const response = await verify(req("verify", { requestId: requested.body.requestId, code: "246810" }));
    const choice = await response.json();
    expect(response.status).toBe(200);
    expect(choice.token).toBeUndefined();
    expect(choice.workspaces).toEqual(expect.arrayContaining([{ id: first.companyId, name: "تجربة 2" }, { id: last.companyId, name: "تجربة 3" }]));
    const selected = await select(req("select", { selectionToken: choice.selectionToken, workspaceId: last.companyId }));
    expect(selected.status).toBe(200);
    expect((await selected.json()).employee.id).toBe(last.employeeId);
    expect((await select(req("select", { selectionToken: choice.selectionToken, workspaceId: first.companyId }))).status).toBe(410);
  });

  it("lets only the owner provision an unlinked employee without an email or password", async () => {
    const owner = await provision(10, null, "COMPANY_OWNER");
    const employee = await db.employee.create({ data: {
      companyId: owner.companyId, employeeCode: "QA-NO-MAIL", fullName: "QA Phone Only", status: "ACTIVE",
    } });
    mock.session.mockResolvedValue({ sub: owner.id, email: owner.email, role: "HR_ADMIN", kind: "tenant", tenantId: owner.companyId });
    expect(await createEmployeePhoneAccount(employee.id, phones[4])).toEqual({ ok: false, error: "forbidden" });
    mock.session.mockResolvedValue({ sub: owner.id, email: owner.email, role: "COMPANY_OWNER", kind: "tenant", tenantId: owner.companyId });
    expect(await createEmployeePhoneAccount(employee.id, phones[4])).toEqual({ ok: true });
    const user = await db.user.findUniqueOrThrow({ where: { employeeId: employee.id } });
    expect(user).toMatchObject({ mobilePhoneOnly: true, mobileLoginPhone: phones[4], role: "EMPLOYEE" });
    expect(user.email.endsWith("@staff.b-attend.invalid")).toBe(true);
    expect(await db.userRoleAssignment.count({ where: { userId: user.id, scopeType: "SELF" } })).toBe(1);
    const requested = await ask(phones[4]);
    const results = await Promise.all([
      verify(req("verify", { requestId: requested.body.requestId, code: "246810" })),
      verify(req("verify", { requestId: requested.body.requestId, code: "246810" })),
    ]);
    expect(results.filter(result => result.status === 200)).toHaveLength(1);
  });

  it("does not grant a session to an inactive subscription", async () => {
    const user = await provision(4, phones[3]);
    const requested = await ask(phones[3]);
    mock.operational.mockImplementationOnce(async (id) => id !== user.companyId);
    const response = await verify(req("verify", { requestId: requested.body.requestId, code: "246810" }));
    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe("SUBSCRIPTION_INACTIVE");
  });
});

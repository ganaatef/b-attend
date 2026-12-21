import { afterAll, afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/tenant", () => ({ requireActiveSubscription: async () => true }));

import { POST as login } from "@/app/api/mobile/auth/login/route";
import { DELETE, PUT } from "@/app/api/mobile/push/devices/route";
import { hashPassword } from "@/lib/auth/password";
import { mobileUpdateTokens } from "@/lib/push/mobile-devices";

const db = new PrismaClient();
const companyIds: string[] = [];

afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await db.mobilePushDevice.deleteMany({ where: { companyId: { in: companyIds } } });
  await db.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await db.employee.deleteMany({ where: { companyId: { in: companyIds } } });
  await db.tenant.deleteMany({ where: { id: { in: companyIds } } });
  await db.$disconnect();
});

const localPassword = "QA-fcm-local-only-32";

async function newEmployee() {
  const suffix = randomUUID();
  const email = "qa-fcm-" + suffix + "@example.com";
  const company = await db.tenant.create({
    data: { slug: "qa-fcm-" + suffix, name: "QA FCM Nonproduction", status: "ACTIVE", ownerName: "QA", ownerEmail: email, ownerPhone: "00000000000" },
  });
  companyIds.push(company.id);
  const employee = await db.employee.create({
    data: { companyId: company.id, employeeCode: "QA-FCM", fullName: "QA FCM Employee", status: "ACTIVE" },
  });
  const user = await db.user.create({
    data: { companyId: company.id, employeeId: employee.id, name: "QA FCM User", email, passwordHash: await hashPassword(localPassword), role: "EMPLOYEE" },
  });
  const response = await login(new NextRequest("http://localhost/api/mobile/auth/login", {
    method: "POST", body: JSON.stringify({ email, password: localPassword }),
  }));
  expect(response.status).toBe(200);
  const { token } = await response.json();
  return { owner: { companyId: company.id, userId: user.id }, bearer: String(token) };
}

function request(method: "PUT" | "DELETE", token: string, bearer?: string) {
  return new NextRequest("http://localhost/api/mobile/push/devices", {
    method, body: JSON.stringify({ token }), headers: bearer ? { authorization: "Bearer " + bearer } : undefined,
  });
}

it("keeps disabled registrations off and enforces employee-device isolation with real database writes", async () => {
  vi.stubEnv("SESSION_SECRET", "test-fcm-local-session-only-32chars");
  vi.stubEnv("MOBILE_PUSH_ENABLED", "");
  const first = await newEmployee();
  const second = await newEmployee();
  const device = "qa-fcm-device-" + randomUUID();
  expect((await PUT(request("PUT", device, first.bearer))).status).toBe(404);
  expect(await db.mobilePushDevice.findUnique({ where: { token: device } })).toBeNull();
  vi.stubEnv("MOBILE_PUSH_ENABLED", "true");
  expect((await PUT(request("PUT", device))).status).toBe(401);
  expect((await PUT(request("PUT", device, first.bearer))).status).toBe(200);
  expect((await PUT(request("PUT", device, first.bearer))).status).toBe(200);
  expect(await db.mobilePushDevice.count({ where: { token: device } })).toBe(1);
  expect((await PUT(request("PUT", device, second.bearer))).status).toBe(409);
  expect((await DELETE(request("DELETE", device, second.bearer))).status).toBe(200);
  expect(await mobileUpdateTokens(second.owner)).toEqual([]);
  expect(await mobileUpdateTokens(first.owner)).toEqual([device]);
  vi.stubEnv("MOBILE_PUSH_ENABLED", "");
  expect(await mobileUpdateTokens(first.owner)).toEqual([]);
  expect((await DELETE(request("DELETE", device, first.bearer))).status).toBe(200);
  expect(await db.mobilePushDevice.findUnique({ where: { token: device } })).toBeNull();
});

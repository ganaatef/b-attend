/** Runtime tests: five wrong passwords lock the website sign-in, the next five start from zero, and an admin can unlock. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

const session = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/auth/session", async (original) => ({ ...(await original<object>()), getSession: async () => session.value, createSession: vi.fn() }));
vi.mock("@/lib/auth/authorization", async (original) => ({
  ...(await original<object>()),
  requirePermission: async () => ({ session: session.value }),
}));

import { launchLoginAction } from "@/app/(auth)/launch-actions";
import { unlockUserAction } from "@/app/(tenant)/access/actions";
import { hashPassword } from "@/lib/auth/password";

const db = new PrismaClient();
const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const email = `lock-${unique}@t.test`;
const PASSWORD = "right-pass-123";
let tenantId = "", userId = "", otherTenant = "";

const login = (password: string) => {
  const form = new FormData();
  form.set("email", email);
  form.set("password", password);
  return launchLoginAction(null as never, form) as Promise<{ errorCode?: string } | undefined>;
};
const row = () => db.user.findUniqueOrThrow({ where: { id: userId }, select: { failedLoginAttempts: true, lockedUntil: true } });

beforeAll(async () => {
  const make = async (key: string) => (await db.tenant.create({ data: { name: key, slug: `${key}-${unique}`, ownerEmail: `${key}-${unique}@t.test`, ownerName: "O", ownerPhone: "+201000000888", status: "ACTIVE" } })).id;
  tenantId = await make("lock");
  otherTenant = await make("lock-other");
  userId = (await db.user.create({ data: { companyId: tenantId, email, passwordHash: await hashPassword(PASSWORD), name: "HR", role: "HR_ADMIN", status: "ACTIVE" } })).id;
});
afterAll(async () => {
  for (const id of [tenantId, otherTenant]) {
    await db.auditLog.deleteMany({ where: { companyId: id } });
    await db.user.deleteMany({ where: { companyId: id } });
    await db.tenant.delete({ where: { id } });
  }
  await db.$disconnect();
});

describe("website sign-in lock", () => {
  it("locks on the fifth wrong password, even for the right one", async () => {
    for (let i = 0; i < 4; i++) expect((await login("wrong"))?.errorCode).toBe("INVALID_CREDENTIALS");
    expect((await row()).lockedUntil).toBeNull();
    await login("wrong");
    expect((await row()).lockedUntil!.getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);
    expect((await login(PASSWORD))?.errorCode).toBe("ACCOUNT_LOCKED");
  });

  it("gives five fresh tries once the lock ends", async () => {
    await db.user.update({ where: { id: userId }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    expect((await login("wrong"))?.errorCode).toBe("INVALID_CREDENTIALS");
    expect(await row()).toEqual({ failedLoginAttempts: 1, lockedUntil: null });
  });

  it("an admin of the same company unlocks; another company's cannot", async () => {
    await db.user.update({ where: { id: userId }, data: { lockedUntil: new Date(Date.now() + 600_000) } });
    session.value = { sub: "x", email: "x@t.test", tenantId: otherTenant };
    expect((await unlockUserAction(userId)).ok).toBe(false);
    expect((await row()).lockedUntil).not.toBeNull();
    session.value = { sub: "x", email: "x@t.test", tenantId };
    expect((await unlockUserAction(userId)).ok).toBe(true);
    expect(await row()).toEqual({ failedLoginAttempts: 0, lockedUntil: null });
  });
});

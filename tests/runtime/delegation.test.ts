/** Run against a disposable test database only. No emails are sent. */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/email/transactional", () => ({ sendTransactionalEmail: vi.fn(async () => ({ sent: false })) }));

import { getSession } from "@/lib/auth/session";
import { inviteUserAction, assignRoleAction, createCustomRoleAction, updateRolePermissionsAction } from "@/app/(tenant)/access/actions";
import { acceptInviteAction } from "@/app/(auth)/invite-actions";
import { ensureSystemRoles, getPermissionAccessScopes, evaluatePermission } from "@/lib/auth/authorization";
import { generateInvitationToken } from "@/lib/auth/invitation-token";

const db = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const fixtureHash = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
let companyId = "", planId = "", hrId = "", delegateId = "", escalatedRoleId = "", managerRoleId = "", employeeRoleId = "", ownerRoleId = "";

function mockActor(role: string, sub: string) {
  vi.mocked(getSession).mockResolvedValue({ sub, kind: "tenant", role, tenantId: companyId, name: "QA", email: "qa@example.com" } as any);
}

beforeAll(async () => {
  const tenant = await db.tenant.create({ data: { name: "QA delegation", slug: `qa-delegation-${suffix}`, ownerEmail: `qa-owner-${suffix}@example.com`, ownerName: "QA", ownerPhone: "+201000000000", status: "ACTIVE" } });
  companyId = tenant.id;
  const plan = await db.plan.create({ data: { slug: `qa-delegation-plan-${suffix}`, name: "QA", priceMonthly: 1, priceAnnual: 10, maxBranches: 10, maxEmployees: 100, maxManagers: 20, maxKiosks: 10, isActive: true } });
  planId = plan.id;
  await db.subscription.create({ data: { tenantId: companyId, planId, status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 86400000), monthlyAmount: 1, annualAmount: 10 } });
  hrId = (await db.user.create({ data: { companyId, name: "QA HR", email: `qa-hr-${suffix}@example.com`, passwordHash: fixtureHash, role: "HR_ADMIN", status: "ACTIVE" } })).id;
  delegateId = (await db.user.create({ data: { companyId, name: "QA delegate", email: `qa-delegate-${suffix}@example.com`, passwordHash: fixtureHash, role: "EMPLOYEE", status: "ACTIVE" } })).id;
  const roles = await ensureSystemRoles(companyId);
  employeeRoleId = roles.find((r) => r.code === "EMPLOYEE")!.id;
  ownerRoleId = roles.find((r) => r.code === "OWNER")!.id;
  escalatedRoleId = (await db.tenantRole.create({ data: { companyId, code: "QA_ESCALATED", name: "QA billing", permissions: { create: { companyId, permissionKey: "billing.manage" } } } })).id;
  managerRoleId = (await db.tenantRole.create({ data: { companyId, code: "QA_DELEGATOR", name: "QA delegate", permissions: { create: { companyId, permissionKey: "users.roles.manage" } } } })).id;
  await db.userRoleAssignment.create({ data: { companyId, userId: delegateId, roleId: managerRoleId, scopeType: "TENANT", scopeKey: "*" } });
});

afterAll(async () => {
  if (companyId) {
    await db.auditLog.deleteMany({ where: { companyId } });
    await db.userInvitationRole.deleteMany({ where: { companyId } });
    await db.userInvitation.deleteMany({ where: { companyId } });
    await db.userRoleAssignment.deleteMany({ where: { companyId } });
    await db.tenantRolePermission.deleteMany({ where: { companyId } });
    await db.tenantRole.deleteMany({ where: { companyId } });
    await db.user.deleteMany({ where: { companyId } });
    await db.subscription.deleteMany({ where: { tenantId: companyId } });
    await db.tenant.delete({ where: { id: companyId } });
  }
  if (planId) await db.plan.delete({ where: { id: planId } });
  await db.$disconnect();
});

describe("prevent unauthorized role grants", () => {
  it("does not let HR invite a login with billing rights or leave an invitation row", async () => {
    mockActor("HR_ADMIN", hrId);
    const email = `qa-invite-${suffix}@example.com`;
    const fd = new FormData();
    fd.set("name", "QA invite"); fd.set("email", email); fd.set("roleId", escalatedRoleId); fd.set("scopeType", "TENANT");
    expect(await inviteUserAction({}, fd)).toMatchObject({ ok: false, error: "You cannot grant permissions outside your own access." });
    expect(await db.userInvitation.count({ where: { companyId, email } })).toBe(0);
  });

  it("rejects an old pending invitation whose inviter cannot delegate that role", async () => {
    const email = `qa-stale-${suffix}@example.com`;
    const { token, tokenHash, expiresAt } = generateInvitationToken();
    await db.userInvitation.create({ data: { companyId, name: "QA stale", email, tokenHash, expiresAt, invitedByUserId: hrId, roles: { create: { companyId, roleId: escalatedRoleId, scopeType: "TENANT", scopeKey: "*" } } } });
    const fd = new FormData(); fd.set("token", token); fd.set("password", "QA-only-pass-123!"); fd.set("confirmPassword", "QA-only-pass-123!");
    expect(await acceptInviteAction({ ok: false }, fd)).toMatchObject({ ok: false });
    expect(await db.user.count({ where: { companyId, email } })).toBe(0);
  });

  it("stops a custom role manager from assigning or creating rights they do not hold, including OWNER", async () => {
    mockActor("EMPLOYEE", delegateId);
    expect(await assignRoleAction({ userId: delegateId, roleId: escalatedRoleId, scopeType: "TENANT" })).toMatchObject({ ok: false });
    expect(await assignRoleAction({ userId: delegateId, roleId: ownerRoleId, scopeType: "TENANT" })).toMatchObject({ ok: false });
    const fd = new FormData(); fd.set("name", "QA invalid"); fd.set("code", "QA_INVALID"); fd.set("permissions", "billing.manage");
    expect(await createCustomRoleAction({}, fd)).toMatchObject({ ok: false });
    expect(await updateRolePermissionsAction(managerRoleId, ["users.roles.manage", "billing.manage"])).toMatchObject({ ok: false });
    expect(await db.tenantRolePermission.count({ where: { companyId, roleId: managerRoleId, permissionKey: "billing.manage" } })).toBe(0);
    expect(await db.tenantRole.count({ where: { companyId, code: "QA_INVALID" } })).toBe(0);
    expect(await db.userRoleAssignment.count({ where: { companyId, userId: delegateId, roleId: { in: [escalatedRoleId, ownerRoleId] } } })).toBe(0);
  });

  it("interprets a legacy employee grant saved at TENANT as self-only", async () => {
    await db.userRoleAssignment.create({ data: { companyId, userId: delegateId, roleId: employeeRoleId, scopeType: "TENANT", scopeKey: "*" } });
    const input = { companyId, userId: delegateId, legacyRole: "EMPLOYEE", permission: "attendance.self.clock" as const };
    expect(await getPermissionAccessScopes(input)).toMatchObject({ tenant: false, self: true });
    expect((await evaluatePermission({ ...input, scope: { targetUserId: hrId } })).allowed).toBe(false);
    expect((await evaluatePermission({ ...input, scope: { targetUserId: delegateId } })).allowed).toBe(true);
  });
});

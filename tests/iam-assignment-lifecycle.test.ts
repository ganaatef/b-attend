import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { userRoleAssignment: { findMany }, division: { findMany: vi.fn().mockResolvedValue([]) }, employee: { findFirst: vi.fn().mockResolvedValue(null) } } }));
vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth/tenant", () => ({ canUseFeature: vi.fn() }));

import { evaluatePermission, getEffectivePermissions, getPermissionAccessScopes } from "@/lib/auth/authorization";

const actor = { companyId: "qa-company", userId: "qa-hr", legacyRole: "HR_ADMIN" };
const request = { ...actor, permission: "employees.view" } as const;
const activeGrant = {
  revokedAt: null,
  expiresAt: null,
  scopeType: "TENANT",
  scopeId: null,
  role: { code: "TEST_ORG_ROLE", companyId: actor.companyId, deletedAt: null, permissions: [{ permissionKey: request.permission }] },
};

describe("IAM assignment lifecycle", () => {
  beforeEach(() => findMany.mockReset());

  it("keeps legacy compatibility only for identities with no assignment history", async () => {
    findMany.mockResolvedValue([]);
    expect(await evaluatePermission(request)).toMatchObject({ allowed: true, source: "legacy" });
    expect(await getPermissionAccessScopes(request)).toMatchObject({ tenant: true });
    expect(await getEffectivePermissions(actor)).toContain(request.permission);
  });

  it.each([
    ["revoked", { ...activeGrant, revokedAt: new Date(0) }],
    ["expired", { ...activeGrant, expiresAt: new Date(0) }],
    ["deleted role", { ...activeGrant, role: { ...activeGrant.role, deletedAt: new Date(0) } }],
    ["foreign company role", { ...activeGrant, role: { ...activeGrant.role, companyId: "other-qa-company" } }],
  ])("does not use inactive IAM history (%s) as a live grant", async (_state, historicalGrant) => {
    findMany.mockResolvedValue([historicalGrant]);
    expect(await evaluatePermission(request)).toMatchObject({ allowed: false, source: "none" });
    expect(await getPermissionAccessScopes(request)).toEqual({ tenant: false, branchIds: [], departmentIds: [], self: false });
    expect(await getEffectivePermissions(actor)).toEqual([]);
    expect(findMany.mock.calls.every(([args]) =>
      JSON.stringify(args.where) === JSON.stringify({ companyId: actor.companyId, userId: actor.userId }),
    )).toBe(true);
  });

  it("keeps a live branch grant effective alongside assignment history", async () => {
    findMany.mockResolvedValue([
      { ...activeGrant, revokedAt: new Date(0) },
      { ...activeGrant, scopeType: "BRANCH", scopeId: "qa-branch" },
    ]);
    expect(await evaluatePermission({ ...request, scope: { branchId: "qa-branch" } }))
      .toMatchObject({ allowed: true, source: "assignment", matchedScopeType: "BRANCH" });
    expect(await getPermissionAccessScopes(request)).toMatchObject({ tenant: false, branchIds: ["qa-branch"] });
    expect(await getEffectivePermissions(actor)).toEqual([request.permission]);
  });
});

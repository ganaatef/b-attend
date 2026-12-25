import { describe, expect, it } from "vitest";
import { mayDelegatePermissions, normalizeRoleGrant, TENANT_GRANT_SCOPE, type DelegationGrant } from "@/lib/auth/delegation-policy";
import { SYSTEM_ROLE_PERMISSIONS } from "@/lib/auth/permission-catalog";

describe("role delegation ceiling", () => {
  it("allows HR to invite another equivalent HR or ordinary employee, but not a role with billing or role-management powers", () => {
    const grants: DelegationGrant[] = [{ ...TENANT_GRANT_SCOPE, permissions: SYSTEM_ROLE_PERMISSIONS.HR_ADMIN }];
    expect(mayDelegatePermissions(grants, SYSTEM_ROLE_PERMISSIONS.HR_ADMIN, TENANT_GRANT_SCOPE)).toBe(true);
    expect(mayDelegatePermissions(grants, SYSTEM_ROLE_PERMISSIONS.EMPLOYEE, { scopeType: "SELF", scopeId: null })).toBe(true);
    expect(mayDelegatePermissions(grants, ["employees.view", "billing.manage"], TENANT_GRANT_SCOPE)).toBe(false);
    expect(mayDelegatePermissions(grants, ["employees.view", "users.roles.manage"], TENANT_GRANT_SCOPE)).toBe(false);
  });

  it("never widens the scope or lets SELF be delegated to a different user", () => {
    const grants: DelegationGrant[] = [{ scopeType: "BRANCH", scopeId: "a", permissions: ["employees.view"] }, { scopeType: "SELF", scopeId: null, permissions: ["attendance.self.clock"] }];
    expect(mayDelegatePermissions(grants, ["employees.view"], { scopeType: "BRANCH", scopeId: "a" })).toBe(true);
    expect(mayDelegatePermissions(grants, ["employees.view"], { scopeType: "BRANCH", scopeId: "b" })).toBe(false);
    expect(mayDelegatePermissions(grants, ["employees.view"], TENANT_GRANT_SCOPE)).toBe(false);
    expect(mayDelegatePermissions(grants, ["employees.view"], { scopeType: "DEPARTMENT", scopeId: "a" })).toBe(false);
    expect(mayDelegatePermissions(grants, ["attendance.self.clock"], { scopeType: "SELF", scopeId: null })).toBe(false);
  });

  it("forces every built-in employee grant to SELF and never delegates the owner role", () => {
    expect(normalizeRoleGrant("EMPLOYEE", TENANT_GRANT_SCOPE)).toEqual({ scopeType: "SELF", scopeId: null });
    expect(normalizeRoleGrant("EMPLOYEE", { scopeType: "BRANCH", scopeId: "a" })).toEqual({ scopeType: "SELF", scopeId: null });
    expect(normalizeRoleGrant("OWNER", TENANT_GRANT_SCOPE)).toBeNull();
    expect(normalizeRoleGrant("DEPT_LEAD", { scopeType: "DEPARTMENT", scopeId: "d" })).toEqual({ scopeType: "DEPARTMENT", scopeId: "d" });
    expect(normalizeRoleGrant("DEPT_LEAD", { scopeType: "DEPARTMENT", scopeId: null })).toBeNull();
  });
});

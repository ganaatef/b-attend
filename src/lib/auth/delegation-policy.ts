import { isPermissionKey, type PermissionKey } from "./permission-catalog";

/** Delegation is intentionally narrower than ordinary effective access. A manager
 * may act on another employee through the reporting chart without being allowed
 * to turn that operational responsibility into someone else's persistent grant. */
export type DelegationScopeType = "TENANT" | "BRANCH" | "DEPARTMENT" | "SELF";
export type DelegationScope = { scopeType: DelegationScopeType; scopeId: string | null };
export type DelegationGrant = DelegationScope & { permissions: readonly PermissionKey[] };

export const TENANT_GRANT_SCOPE: DelegationScope = { scopeType: "TENANT", scopeId: null };

export function normalizeRoleGrant(roleCode: string, scope: DelegationScope): DelegationScope | null {
  // Transferring ownership is a separate, protected workflow.
  if (roleCode === "OWNER") return null;
  if (roleCode === "EMPLOYEE") return { scopeType: "SELF", scopeId: null };
  if (scope.scopeType === "TENANT" || scope.scopeType === "SELF") return { scopeType: scope.scopeType, scopeId: null };
  if ((scope.scopeType === "BRANCH" || scope.scopeType === "DEPARTMENT") && scope.scopeId) return scope;
  return null;
}

/** SELF belongs to the *other* person being invited/assigned. An actor's SELF
 * access never authorizes granting permissions to someone else. Branch and
 * department are independent axes, not interchangeable scopes. */
export function delegationScopeContains(grant: DelegationScope, target: DelegationScope): boolean {
  if (grant.scopeType === "TENANT") return true;
  return (grant.scopeType === "BRANCH" || grant.scopeType === "DEPARTMENT")
    && grant.scopeType === target.scopeType && Boolean(grant.scopeId && grant.scopeId === target.scopeId);
}

export function mayDelegatePermissions(grants: readonly DelegationGrant[], permissions: readonly string[], target: DelegationScope): boolean {
  return permissions.every((permission) => isPermissionKey(permission) && grants.some((grant) =>
    grant.permissions.includes(permission) && delegationScopeContains(grant, target),
  ));
}

import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { PERMISSIONS, permissionsForLegacyRole, isPermissionKey } from "./permission-catalog";
import { type DelegationGrant, TENANT_GRANT_SCOPE, normalizeRoleGrant } from "./delegation-policy";

/** Load the delegator's current explicit authority from the same tenant, not JWT claims.
 * Revoked/expired IAM grants never fall back to old legacy roles. Operational
 * reporting-chart/division reach and a SELF grant are not delegation authority. */
export async function loadDelegationGrants(companyId: string, userId: string, client: Prisma.TransactionClient = db): Promise<DelegationGrant[]> {
  const user = await client.user.findFirst({
    where: { companyId, id: userId, deletedAt: null, status: "ACTIVE" },
    select: { role: true, roleAssignments: { where: { companyId }, include: { role: { include: { permissions: true } } } } },
  });
  if (!user) return [];
  if (user.role === "COMPANY_OWNER") return [{ ...TENANT_GRANT_SCOPE, permissions: PERMISSIONS }];
  if (user.roleAssignments.length) {
    const now = new Date();
    return user.roleAssignments.flatMap((grant) => {
      if (grant.revokedAt || (grant.expiresAt && grant.expiresAt <= now) || grant.role.deletedAt || grant.role.companyId !== companyId) return [];
      const normalized = normalizeRoleGrant(grant.role.code, { scopeType: grant.scopeType, scopeId: grant.scopeId });
      if (!normalized) return [];
      return [{ ...normalized, permissions: grant.role.permissions.filter((p) => p.companyId === companyId).map((p) => p.permissionKey).filter(isPermissionKey) }];
    });
  }
  const permissions = permissionsForLegacyRole(user.role);
  if (user.role === "HR_ADMIN") return [{ ...TENANT_GRANT_SCOPE, permissions }];
  if (user.role === "BRANCH_MANAGER") {
    const branches = await client.branch.findMany({ where: { companyId, managerId: userId, deletedAt: null }, select: { id: true } });
    return branches.map((branch) => ({ scopeType: "BRANCH", scopeId: branch.id, permissions }));
  }
  return [{ scopeType: "SELF", scopeId: null, permissions }];
}

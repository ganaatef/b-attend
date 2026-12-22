import type { Prisma } from "@prisma/client";
import type { PermissionAccessScopes } from "@/lib/auth/authorization";

/** A company boundary is mandatory, including for organization-wide grants. */
export function employeeDirectoryWhere(
  companyId: string,
  userId: string,
  scopes: PermissionAccessScopes,
): Prisma.EmployeeWhereInput | null {
  const base = { companyId, deletedAt: null };
  if (scopes.tenant) return base;
  const or: Prisma.EmployeeWhereInput[] = [];
  if (scopes.branchIds.length) or.push({ branchId: { in: scopes.branchIds } });
  if (scopes.departmentIds.length) or.push({ departmentId: { in: scopes.departmentIds } });
  if (scopes.divisionIds?.length) or.push({ divisionId: { in: scopes.divisionIds } });
  if (scopes.self) or.push({ userId });
  return or.length ? { ...base, OR: or } : null;
}

export function hasEmployeeCreationScope(scopes: PermissionAccessScopes): boolean {
  // A new employee does not have a target user yet: SELF cannot authorize creation.
  return scopes.tenant || scopes.branchIds.length > 0 || scopes.departmentIds.length > 0;
}

/** True when the scope reaches other people (SELF alone does not). */
export function hasTeamAccess(scopes: PermissionAccessScopes): boolean {
  return scopes.tenant || scopes.branchIds.length > 0 || scopes.departmentIds.length > 0 || (scopes.divisionIds?.length ?? 0) > 0;
}

/** Employees a team scope reaches: its branches, departments and directorates. */
export function teamEmployeeScopeWhere(scopes: PermissionAccessScopes): Prisma.EmployeeWhereInput {
  if (scopes.tenant) return {};
  return { OR: [{ branchId: { in: scopes.branchIds } }, { departmentId: { in: scopes.departmentIds } }, { divisionId: { in: scopes.divisionIds ?? [] } }] };
}

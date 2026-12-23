import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { canUseFeature } from "@/lib/auth/tenant";
import {
  PERMISSIONS,
  SYSTEM_ROLE_CODES,
  SYSTEM_ROLE_PERMISSIONS,
  type PermissionKey,
  permissionsForLegacyRole,
} from "@/lib/auth/permission-catalog";

export type AccessScopeType = "TENANT" | "BRANCH" | "DEPARTMENT" | "SELF";

export type AuthorizationScope = {
  branchId?: string | null;
  departmentId?: string | null;
  targetUserId?: string | null;
  /** The target employee's directorate (its manager may act on them). */
  divisionId?: string | null;
};

export type AuthorizationDecision = {
  allowed: boolean;
  permission: PermissionKey;
  source: "owner" | "assignment" | "legacy" | "none" | "entitlement" | "division";
  matchedRoleCode?: string;
  matchedScopeType?: AccessScopeType;
  matchedScopeId?: string | null;
  reason?: string;
};

export type PermissionAccessScopes = {
  tenant: boolean;
  branchIds: string[];
  departmentIds: string[];
  self: boolean;
  /** Directorates the user manages: everyone whose employee record is in one. */
  divisionIds?: string[];
};

/**
 * What a directorate (Division) manager may do for the people of their
 * directorate, on top of their own role: see the team, plan its shifts, decide
 * its requests (overtime follows the company's approval steps, so with two
 * steps HR still has the final word), and give and review tasks. Salaries,
 * advances, payroll and employee files are not included.
 */
export const DIVISION_MANAGER_PERMISSIONS: readonly PermissionKey[] = [
  "employees.view",
  "attendance.team.view",
  "leave.team.view",
  "schedules.team.view",
  "attendance.approve",
  "leave.approve",
  "schedules.manage",
  "tasks.view",
  "tasks.manage",
];

/** Active directorates the user manages, and the departments inside them. */
export async function managedDivisionScope(companyId: string, userId: string): Promise<{ divisionIds: string[]; departmentIds: string[] }> {
  const divisions = await db.division.findMany({
    where: { companyId, managerUserId: userId, active: true },
    select: { id: true, departments: { select: { id: true } } },
  });
  return { divisionIds: divisions.map((d) => d.id), departmentIds: divisions.flatMap((d) => d.departments.map((x) => x.id)) };
}

function assignmentIsActive(assignment: { expiresAt: Date | null; revokedAt: Date | null }, now: Date) {
  if (assignment.revokedAt) return false;
  if (assignment.expiresAt && assignment.expiresAt <= now) return false;
  return true;
}

export function scopeMatches(
  scopeType: AccessScopeType,
  scopeId: string | null,
  actorUserId: string,
  target: AuthorizationScope = {},
): boolean {
  if (scopeType === "TENANT") return true;
  if (scopeType === "BRANCH") return Boolean(scopeId && target.branchId && scopeId === target.branchId);
  if (scopeType === "DEPARTMENT") return Boolean(scopeId && target.departmentId && scopeId === target.departmentId);
  if (scopeType === "SELF") return Boolean(target.targetUserId && target.targetUserId === actorUserId);
  return false;
}

/**
 * Seeds/synchronizes the built-in tenant roles. Existing custom roles are
 * never touched. System role permissions are code-controlled so security fixes
 * can be rolled out consistently across tenants.
 */
const SYSTEM_ROLE_DEFINITIONS = [
  { code: SYSTEM_ROLE_CODES.OWNER, name: "Company Owner", legacyRole: "COMPANY_OWNER" },
  { code: SYSTEM_ROLE_CODES.HR_ADMIN, name: "HR Admin", legacyRole: "HR_ADMIN" },
  { code: SYSTEM_ROLE_CODES.ACCOUNTANT, name: "Accountant", legacyRole: "EMPLOYEE" },
  { code: SYSTEM_ROLE_CODES.BRANCH_MANAGER, name: "Branch Manager", legacyRole: "BRANCH_MANAGER" },
  { code: SYSTEM_ROLE_CODES.EMPLOYEE, name: "Employee", legacyRole: "EMPLOYEE" },
] as const;

export async function ensureSystemRoles(companyId: string) {
  return db.$transaction((tx) => seedSystemRoles(tx, companyId));
}

/**
 * Same as ensureSystemRoles, inside a transaction the caller already holds
 * (used when a new tenant is provisioned in one transaction).
 */
export async function seedSystemRoles(tx: Prisma.TransactionClient, companyId: string) {
  const result: Array<{ id: string; code: string }> = [];

  for (const definition of SYSTEM_ROLE_DEFINITIONS) {
    const role = await tx.tenantRole.upsert({
      where: { companyId_code: { companyId, code: definition.code } },
      update: {
        name: definition.name,
        description: `Built-in B-Attend role: ${definition.name}`,
        isSystem: true,
        isEditable: false,
        deletedAt: null,
      },
      create: {
        companyId,
        code: definition.code,
        name: definition.name,
        description: `Built-in B-Attend role: ${definition.name}`,
        isSystem: true,
        isEditable: false,
      },
    });

    await tx.tenantRolePermission.deleteMany({ where: { companyId, roleId: role.id } });
    await tx.tenantRolePermission.createMany({
      data: SYSTEM_ROLE_PERMISSIONS[definition.code].map((permissionKey) => ({
        companyId,
        roleId: role.id,
        permissionKey,
      })),
      skipDuplicates: true,
    });
    result.push({ id: role.id, code: role.code });
  }

  return result;
}

export async function ensureLegacyUserAssignment(input: {
  companyId: string;
  userId: string;
  legacyRole: string;
  branchId?: string | null;
}) {
  const roles = await ensureSystemRoles(input.companyId);
  const roleCode = input.legacyRole === "COMPANY_OWNER"
    ? SYSTEM_ROLE_CODES.OWNER
    : input.legacyRole === "HR_ADMIN"
      ? SYSTEM_ROLE_CODES.HR_ADMIN
      : input.legacyRole === "BRANCH_MANAGER"
        ? SYSTEM_ROLE_CODES.BRANCH_MANAGER
        : SYSTEM_ROLE_CODES.EMPLOYEE;
  const role = roles.find((item) => item.code === roleCode);
  if (!role) throw new Error("SYSTEM_ROLE_NOT_FOUND");

  const scopeType: AccessScopeType = roleCode === SYSTEM_ROLE_CODES.OWNER || roleCode === SYSTEM_ROLE_CODES.HR_ADMIN
    ? "TENANT"
    : roleCode === SYSTEM_ROLE_CODES.BRANCH_MANAGER && input.branchId
      ? "BRANCH"
      : "SELF";
  const scopeId = scopeType === "BRANCH" ? input.branchId ?? null : null;
  const scopeKey = scopeId ?? "*";

  return db.userRoleAssignment.upsert({
    where: {
      userId_roleId_scopeType_scopeKey: {
        userId: input.userId,
        roleId: role.id,
        scopeType,
        scopeKey,
      },
    },
    update: { revokedAt: null, expiresAt: null, scopeId },
    create: {
      companyId: input.companyId,
      userId: input.userId,
      roleId: role.id,
      scopeType,
      scopeId,
      scopeKey,
    },
  });
}

async function loadAssignments(companyId: string, userId: string) {
  const now = new Date();
  const assignments = await db.userRoleAssignment.findMany({
    where: {
      companyId,
      userId,
    },
    include: {
      role: {
        include: { permissions: true },
      },
    },
  });
  // A revoked/expired grant still proves that this identity was provisioned
  // in IAM. Never restore its legacy permissions just because no grant is active.
  return {
    provisioned: assignments.length > 0,
    active: assignments.filter((assignment) => assignmentIsActive(assignment, now) && !assignment.role.deletedAt),
  };
}

/**
 * Resolve all data scopes in which a user holds one permission. Query-oriented
 * pages use this to build their database filter once, rather than loading a
 * tenant-wide dataset and filtering it after the fact.
 */
export async function getPermissionAccessScopes(input: {
  companyId: string;
  userId: string;
  legacyRole: string;
  permission: PermissionKey;
}): Promise<PermissionAccessScopes> {
  const base = await baseAccessScopes(input);
  if (base.tenant || !DIVISION_MANAGER_PERMISSIONS.includes(input.permission)) return base;
  // A directorate manager also covers the departments of their directorate.
  const division = await managedDivisionScope(input.companyId, input.userId);
  if (division.divisionIds.length === 0) return base;
  return { ...base, departmentIds: [...new Set([...base.departmentIds, ...division.departmentIds])], divisionIds: division.divisionIds };
}

async function baseAccessScopes(input: {
  companyId: string;
  userId: string;
  legacyRole: string;
  permission: PermissionKey;
}): Promise<PermissionAccessScopes> {
  const empty: PermissionAccessScopes = { tenant: false, branchIds: [], departmentIds: [], self: false };

  if (input.legacyRole === "COMPANY_OWNER") return { ...empty, tenant: true };

  const { active: assignments, provisioned } = await loadAssignments(input.companyId, input.userId);
  if (!provisioned) {
    if (!permissionsForLegacyRole(input.legacyRole).includes(input.permission)) return empty;
    if (input.legacyRole === "HR_ADMIN") return { ...empty, tenant: true };
    if (input.legacyRole === "EMPLOYEE") return { ...empty, self: true };
    if (input.legacyRole === "BRANCH_MANAGER") {
      const branches = await db.branch.findMany({
        where: { companyId: input.companyId, managerId: input.userId, deletedAt: null },
        select: { id: true },
      });
      return { ...empty, branchIds: branches.map((branch) => branch.id) };
    }
    return empty;
  }

  const branchIds = new Set<string>();
  const departmentIds = new Set<string>();
  let self = false;

  for (const assignment of assignments) {
    if (assignment.role.deletedAt || !assignment.role.permissions.some((item) => item.permissionKey === input.permission)) continue;
    const scopeType = assignment.scopeType as AccessScopeType;
    if (scopeType === "TENANT") return { ...empty, tenant: true };
    if (scopeType === "BRANCH" && assignment.scopeId) branchIds.add(assignment.scopeId);
    if (scopeType === "DEPARTMENT" && assignment.scopeId) departmentIds.add(assignment.scopeId);
    if (scopeType === "SELF") self = true;
  }

  return {
    tenant: false,
    branchIds: [...branchIds],
    departmentIds: [...departmentIds],
    self,
  };
}

export async function evaluatePermission(input: {
  companyId: string;
  userId: string;
  legacyRole: string;
  permission: PermissionKey;
  scope?: AuthorizationScope;
}): Promise<AuthorizationDecision> {
  const decision = await baseEvaluatePermission(input);
  if (decision.allowed || !DIVISION_MANAGER_PERMISSIONS.includes(input.permission) || !input.scope) return decision;
  // A directorate manager, for someone in their directorate (by department, or
  // the target person's own directorate). Never to decide or plan for
  // themselves, even when they sit inside the directorate they manage.
  if (input.scope.targetUserId === input.userId && !input.permission.endsWith(".view")) return decision;
  const division = await managedDivisionScope(input.companyId, input.userId);
  if (division.divisionIds.length === 0) return decision;
  let covered = Boolean(input.scope.departmentId && division.departmentIds.includes(input.scope.departmentId));
  if (!covered && input.scope.divisionId) covered = division.divisionIds.includes(input.scope.divisionId);
  if (!covered && input.scope.targetUserId) {
    const target = await db.employee.findFirst({ where: { companyId: input.companyId, userId: input.scope.targetUserId, deletedAt: null }, select: { divisionId: true } });
    covered = Boolean(target?.divisionId && division.divisionIds.includes(target.divisionId));
  }
  return covered ? { allowed: true, permission: input.permission, source: "division", matchedScopeType: "DEPARTMENT" } : decision;
}

async function baseEvaluatePermission(input: {
  companyId: string;
  userId: string;
  legacyRole: string;
  permission: PermissionKey;
  scope?: AuthorizationScope;
}): Promise<AuthorizationDecision> {
  if (input.legacyRole === "COMPANY_OWNER") {
    return { allowed: true, permission: input.permission, source: "owner", matchedRoleCode: SYSTEM_ROLE_CODES.OWNER, matchedScopeType: "TENANT" };
  }

  const { active: assignments, provisioned } = await loadAssignments(input.companyId, input.userId);
  if (!provisioned) {
    const allowed = permissionsForLegacyRole(input.legacyRole).includes(input.permission);
    return {
      allowed,
      permission: input.permission,
      source: allowed ? "legacy" : "none",
      reason: allowed ? "Legacy role fallback while IAM assignments are not provisioned" : "Permission not granted",
    };
  }

  for (const assignment of assignments) {
    if (assignment.role.deletedAt || !assignment.role.permissions.some((item) => item.permissionKey === input.permission)) continue;
    if (!scopeMatches(assignment.scopeType as AccessScopeType, assignment.scopeId, input.userId, input.scope)) continue;
    return {
      allowed: true,
      permission: input.permission,
      source: "assignment",
      matchedRoleCode: assignment.role.code,
      matchedScopeType: assignment.scopeType as AccessScopeType,
      matchedScopeId: assignment.scopeId,
    };
  }

  return { allowed: false, permission: input.permission, source: "none", reason: "No active role assignment grants this permission in the requested scope" };
}

export async function hasPermission(
  permission: PermissionKey,
  scope: AuthorizationScope = {},
): Promise<boolean> {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return false;
  const decision = await evaluatePermission({
    companyId: session.tenantId,
    userId: session.sub,
    legacyRole: session.role,
    permission,
    scope,
  });
  return decision.allowed;
}

export async function requirePermission(
  permission: PermissionKey,
  scope: AuthorizationScope = {},
) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) throw new Error("UNAUTHENTICATED");
  const decision = await evaluatePermission({
    companyId: session.tenantId,
    userId: session.sub,
    legacyRole: session.role,
    permission,
    scope,
  });
  if (!decision.allowed) throw new Error(`PERMISSION_DENIED:${permission}`);
  return { session, decision };
}

/**
 * Authorization and subscription entitlements are deliberately separate.
 * This helper enforces both when a capability is sold as a plan feature.
 */
export async function requirePermissionAndEntitlement(
  permission: PermissionKey,
  featureKey: string,
  scope: AuthorizationScope = {},
) {
  const authorized = await requirePermission(permission, scope);
  const entitled = await canUseFeature(authorized.session.tenantId!, featureKey);
  if (!entitled) throw new Error(`ENTITLEMENT_REQUIRED:${featureKey}`);
  return authorized;
}

export async function getEffectivePermissions(input: {
  companyId: string;
  userId: string;
  legacyRole: string;
}): Promise<PermissionKey[]> {
  if (input.legacyRole === "COMPANY_OWNER") return [...PERMISSIONS];
  const [{ active: assignments, provisioned }, division] = await Promise.all([
    loadAssignments(input.companyId, input.userId),
    managedDivisionScope(input.companyId, input.userId),
  ]);
  const extra = division.divisionIds.length > 0 ? DIVISION_MANAGER_PERMISSIONS : [];
  if (!provisioned) return [...new Set([...permissionsForLegacyRole(input.legacyRole), ...extra])];
  const keys = new Set<PermissionKey>(extra);
  for (const assignment of assignments) {
    for (const permission of assignment.role.permissions) {
      if ((PERMISSIONS as readonly string[]).includes(permission.permissionKey)) keys.add(permission.permissionKey as PermissionKey);
    }
  }
  return [...keys];
}

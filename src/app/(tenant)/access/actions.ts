"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { logTenantEvent } from "@/lib/auth/audit";
import { ensureSystemRoles, requirePermission, type AccessScopeType } from "@/lib/auth/authorization";
import { SYSTEM_ROLE_CODES, isPermissionKey } from "@/lib/auth/permission-catalog";
import { buildInvitationUrl, generateInvitationToken } from "@/lib/auth/invitation-token";
import { sendTransactionalEmail } from "@/lib/email/transactional";
import { invitationEmail } from "@/lib/email/templates";
import { roleDisplayName } from "@/lib/auth/permission-labels";
import { loadDelegationGrants } from "@/lib/auth/delegation";
import { mayDelegatePermissions, normalizeRoleGrant, TENANT_GRANT_SCOPE } from "@/lib/auth/delegation-policy";

const DELEGATION_DENIED = "You cannot grant permissions outside your own access.";

const ScopeTypeSchema = z.enum(["TENANT", "BRANCH", "DEPARTMENT", "SELF"]);

async function validateScope(companyId: string, scopeType: AccessScopeType, scopeId?: string | null) {
  if (scopeType === "TENANT" || scopeType === "SELF") return { ok: true as const, scopeId: null, scopeKey: "*" };
  if (!scopeId) return { ok: false as const, error: "A scope is required for this role assignment." };

  if (scopeType === "BRANCH") {
    const branch = await db.branch.findFirst({ where: { id: scopeId, companyId, deletedAt: null }, select: { id: true } });
    if (!branch) return { ok: false as const, error: "Branch not found." };
  } else {
    const department = await db.department.findFirst({ where: { id: scopeId, companyId }, select: { id: true } });
    if (!department) return { ok: false as const, error: "Department not found." };
  }
  return { ok: true as const, scopeId, scopeKey: scopeId };
}

function normalizeRoleCode(value: string) {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

export async function syncSystemRolesAction() {
  const { session } = await requirePermission("users.roles.manage");
  await ensureSystemRoles(session.tenantId!);
  await logTenantEvent({
    companyId: session.tenantId!,
    actorId: session.sub,
    actorEmail: session.email,
    action: "SYSTEM_ROLES_SYNCED",
    entityType: "TenantRole",
  });
  revalidatePath("/access");
  return { ok: true };
}

const CreateRoleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(48),
  description: z.string().trim().max(300).optional(),
  permissions: z.string().default(""),
});

export async function createCustomRoleAction(prev: unknown, formData: FormData) {
  try {
    const { session } = await requirePermission("users.roles.manage");
    const parsed = CreateRoleSchema.safeParse({
      name: formData.get("name"),
      code: formData.get("code"),
      description: formData.get("description") || undefined,
      permissions: formData.get("permissions") || "",
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message || "Invalid role" };

    const code = normalizeRoleCode(parsed.data.code);
    if (!code) return { ok: false, error: "Role code is invalid." };
    if (Object.values<string>(SYSTEM_ROLE_CODES).includes(code)) {
      return { ok: false, error: "This role code is reserved by the system." };
    }

    const permissions = [...new Set(parsed.data.permissions.split(",").map((value) => value.trim()).filter(isPermissionKey))];
    if (permissions.length === 0) return { ok: false, error: "Select at least one permission." };

    const role = await db.$transaction(async (tx) => {
      const grants = await loadDelegationGrants(session.tenantId!, session.sub, tx);
      if (!mayDelegatePermissions(grants, ["users.roles.manage", ...permissions], TENANT_GRANT_SCOPE)) throw new Error(DELEGATION_DENIED);
      const created = await tx.tenantRole.create({
        data: {
          companyId: session.tenantId!,
          name: parsed.data.name,
          code,
          description: parsed.data.description || null,
          isSystem: false,
          isEditable: true,
        },
      });
      await tx.tenantRolePermission.createMany({
        data: permissions.map((permissionKey) => ({ companyId: session.tenantId!, roleId: created.id, permissionKey })),
      });
      return created;
    });

    await logTenantEvent({
      companyId: session.tenantId!,
      actorId: session.sub,
      actorEmail: session.email,
      action: "CUSTOM_ROLE_CREATED",
      entityType: "TenantRole",
      entityId: role.id,
      afterData: { code, permissions },
    });
    revalidatePath("/access");
    return { ok: true };
  } catch (error) {
    if (error instanceof Error && error.message === DELEGATION_DENIED) return { ok: false, error: DELEGATION_DENIED };
    if (String(error).includes("Unique constraint")) return { ok: false, error: "Role code already exists." };
    console.error("[access] createCustomRoleAction failed", error);
    return { ok: false, error: "Could not create the role." };
  }
}

export async function updateRolePermissionsAction(roleId: string, permissionKeys: string[]) {
  const { session } = await requirePermission("users.roles.manage");
  const role = await db.tenantRole.findFirst({
    where: { id: roleId, companyId: session.tenantId!, deletedAt: null },
    select: { id: true, code: true, isSystem: true, isEditable: true },
  });
  if (!role) return { ok: false, error: "Role not found." };
  if (role.isSystem || !role.isEditable) return { ok: false, error: "Built-in roles are code-controlled and cannot be edited." };

  const permissions = [...new Set(permissionKeys.filter(isPermissionKey))];
  if (permissions.length === 0) return { ok: false, error: "A role must have at least one permission." };

  const changed = await db.$transaction(async (tx) => {
    const liveRole = await tx.tenantRole.findFirst({ where: { id: roleId, companyId: session.tenantId!, deletedAt: null, isSystem: false, isEditable: true }, include: { permissions: true } });
    if (!liveRole) return false;
    const grants = await loadDelegationGrants(session.tenantId!, session.sub, tx);
    // A role definition may affect all its existing assignments, so require
    // tenant-wide authority over both its old and its proposed permissions.
    if (!mayDelegatePermissions(grants, ["users.roles.manage", ...liveRole.permissions.map((p) => p.permissionKey), ...permissions], TENANT_GRANT_SCOPE)) return false;
    await tx.tenantRolePermission.deleteMany({ where: { companyId: session.tenantId!, roleId } });
    await tx.tenantRolePermission.createMany({
      data: permissions.map((permissionKey) => ({ companyId: session.tenantId!, roleId, permissionKey })),
    });
    return true;
  });
  if (!changed) return { ok: false, error: DELEGATION_DENIED };
  await logTenantEvent({
    companyId: session.tenantId!,
    actorId: session.sub,
    actorEmail: session.email,
    action: "ROLE_PERMISSIONS_UPDATED",
    entityType: "TenantRole",
    entityId: roleId,
    afterData: { permissions },
  });
  revalidatePath("/access");
  return { ok: true };
}

const InviteSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  employeeId: z.string().trim().optional(),
  roleId: z.string().trim().min(1),
  scopeType: ScopeTypeSchema.default("TENANT"),
  scopeId: z.string().trim().optional(),
});

export async function inviteUserAction(prev: unknown, formData: FormData) {
  try {
    const { session } = await requirePermission("users.invite");
    await ensureSystemRoles(session.tenantId!);
    const parsed = InviteSchema.safeParse({
      name: formData.get("name"),
      email: formData.get("email"),
      employeeId: formData.get("employeeId") || undefined,
      roleId: formData.get("roleId"),
      scopeType: formData.get("scopeType") || "TENANT",
      scopeId: formData.get("scopeId") || undefined,
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message || "Invalid invitation" };
    const input = parsed.data;

    const role = await db.tenantRole.findFirst({
      where: { id: input.roleId, companyId: session.tenantId!, deletedAt: null },
      select: { id: true, code: true, name: true, isSystem: true },
    });
    if (!role) return { ok: false, error: "Role not found." };
    if (role.code === "OWNER") return { ok: false, error: "Use the ownership-transfer flow to change the primary owner." };

    const existingUser = await db.user.findFirst({
      where: { companyId: session.tenantId!, email: input.email, deletedAt: null },
      select: { id: true },
    });
    if (existingUser) return { ok: false, error: "A user with this email already exists in this company." };

    if (input.employeeId) {
      const employee = await db.employee.findFirst({
        where: { id: input.employeeId, companyId: session.tenantId!, deletedAt: null },
        select: { id: true, user: { select: { id: true } } },
      });
      if (!employee) return { ok: false, error: "Employee not found." };
      if (employee.user) return { ok: false, error: "This employee already has an app account." };
    }

    const normalized = normalizeRoleGrant(role.code, { scopeType: input.scopeType, scopeId: input.scopeId ?? null });
    if (!normalized) return { ok: false, error: "A scope is required for this role assignment." };
    const scope = await validateScope(session.tenantId!, normalized.scopeType, normalized.scopeId);
    if (!scope.ok) return { ok: false, error: scope.error };

    const { token, tokenHash, expiresAt } = generateInvitationToken();
    const invitation = await db.$transaction(async (tx) => {
      const liveRole = await tx.tenantRole.findFirst({ where: { id: role.id, code: role.code, companyId: session.tenantId!, deletedAt: null }, include: { permissions: true } });
      const grants = await loadDelegationGrants(session.tenantId!, session.sub, tx);
      if (!liveRole || !mayDelegatePermissions(grants, ["users.invite"], TENANT_GRANT_SCOPE)
        || !mayDelegatePermissions(grants, liveRole.permissions.map((p) => p.permissionKey), normalized)) throw new Error(DELEGATION_DENIED);
      await tx.userInvitation.updateMany({
        where: { companyId: session.tenantId!, email: input.email, status: "PENDING" },
        data: { status: "REVOKED", revokedAt: new Date() },
      });
      const created = await tx.userInvitation.create({
        data: {
          companyId: session.tenantId!,
          email: input.email,
          name: input.name,
          employeeId: input.employeeId || null,
          tokenHash,
          status: "PENDING",
          expiresAt,
          invitedByUserId: session.sub,
        },
      });
      await tx.userInvitationRole.create({
        data: {
          companyId: session.tenantId!,
          invitationId: created.id,
          roleId: role.id,
          scopeType: normalized.scopeType,
          scopeId: scope.scopeId,
          scopeKey: scope.scopeKey,
        },
      });
      return created;
    });

    const invitationUrl = buildInvitationUrl(token);
    const company = await db.tenant.findUnique({ where: { id: session.tenantId! }, select: { name: true, nameAr: true } });
    const delivery = await sendTransactionalEmail(invitationEmail({
      to: input.email,
      name: input.name,
      company: company?.nameAr || company?.name || "TeamLano",
      role: { ar: roleDisplayName(role, true), en: roleDisplayName(role, false) },
      url: invitationUrl,
      hours: 72,
    }));

    await logTenantEvent({
      companyId: session.tenantId!,
      actorId: session.sub,
      actorEmail: session.email,
      action: "USER_INVITED",
      entityType: "UserInvitation",
      entityId: invitation.id,
      afterData: { email: input.email, roleCode: role.code, scopeType: normalized.scopeType, scopeId: scope.scopeId, emailSent: delivery.sent },
    });
    revalidatePath("/access");
    return { ok: true, emailSent: delivery.sent, invitationUrl: delivery.sent ? undefined : invitationUrl };
  } catch (error) {
    if (error instanceof Error && error.message === DELEGATION_DENIED) return { ok: false, error: DELEGATION_DENIED };
    console.error("[access] inviteUserAction failed", error);
    return { ok: false, error: "Could not create the invitation." };
  }
}

export async function revokeInvitationAction(invitationId: string) {
  const { session } = await requirePermission("users.manage");
  const result = await db.userInvitation.updateMany({
    where: { id: invitationId, companyId: session.tenantId!, status: "PENDING" },
    data: { status: "REVOKED", revokedAt: new Date() },
  });
  if (result.count === 0) return { ok: false, error: "Invitation not found or already closed." };
  await logTenantEvent({
    companyId: session.tenantId!,
    actorId: session.sub,
    actorEmail: session.email,
    action: "USER_INVITATION_REVOKED",
    entityType: "UserInvitation",
    entityId: invitationId,
  });
  revalidatePath("/access");
  return { ok: true };
}

export async function suspendUserAction(userId: string) {
  const { session } = await requirePermission("users.manage");
  if (userId === session.sub) return { ok: false, error: "You cannot suspend your own account." };
  const user = await db.user.findFirst({ where: { id: userId, companyId: session.tenantId!, deletedAt: null } });
  if (!user) return { ok: false, error: "User not found." };
  if (user.role === "COMPANY_OWNER") return { ok: false, error: "The primary owner cannot be suspended. Transfer ownership first." };

  await db.user.update({ where: { id: user.id }, data: { status: "SUSPENDED" } });
  await logTenantEvent({
    companyId: session.tenantId!,
    actorId: session.sub,
    actorEmail: session.email,
    action: "USER_SUSPENDED",
    entityType: "User",
    entityId: user.id,
  });
  revalidatePath("/access");
  return { ok: true };
}

export async function restoreUserAction(userId: string) {
  const { session } = await requirePermission("users.manage");
  const user = await db.user.findFirst({ where: { id: userId, companyId: session.tenantId!, deletedAt: null } });
  if (!user) return { ok: false, error: "User not found." };
  await db.user.update({ where: { id: user.id }, data: { status: "ACTIVE" } });
  await logTenantEvent({
    companyId: session.tenantId!,
    actorId: session.sub,
    actorEmail: session.email,
    action: "USER_RESTORED",
    entityType: "User",
    entityId: user.id,
  });
  revalidatePath("/access");
  return { ok: true };
}

/** Ends a wrong-password lock before its 15 minutes are up. The password stays the same. */
export async function unlockUserAction(userId: string) {
  const { session } = await requirePermission("users.manage");
  const user = await db.user.findFirst({ where: { id: userId, companyId: session.tenantId!, deletedAt: null, role: { not: "COMPANY_OWNER" } }, select: { id: true } });
  if (!user) return { ok: false, error: "User not found." };
  await db.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
  await logTenantEvent({
    companyId: session.tenantId!,
    actorId: session.sub,
    actorEmail: session.email,
    action: "USER_UNLOCKED",
    entityType: "User",
    entityId: user.id,
  });
  revalidatePath("/access");
  return { ok: true };
}

export async function assignRoleAction(input: {
  userId: string;
  roleId: string;
  scopeType: AccessScopeType;
  scopeId?: string | null;
}) {
  const { session } = await requirePermission("users.roles.manage");
  const [user, role] = await Promise.all([
    db.user.findFirst({ where: { id: input.userId, companyId: session.tenantId!, deletedAt: null } }),
    db.tenantRole.findFirst({ where: { id: input.roleId, companyId: session.tenantId!, deletedAt: null } }),
  ]);
  if (!user || !role) return { ok: false, error: "User or role not found." };
  if (user.role === "COMPANY_OWNER") return { ok: false, error: "Primary owner access is protected." };
  if (role.code === "OWNER") return { ok: false, error: "Use the ownership-transfer flow to change the primary owner." };
  const scopeType = ScopeTypeSchema.safeParse(input.scopeType);
  if (!scopeType.success) return { ok: false, error: "A scope is required for this role assignment." };
  const normalized = normalizeRoleGrant(role.code, { scopeType: scopeType.data, scopeId: input.scopeId ?? null });
  if (!normalized) return { ok: false, error: "A scope is required for this role assignment." };
  const scope = await validateScope(session.tenantId!, normalized.scopeType, normalized.scopeId);
  if (!scope.ok) return { ok: false, error: scope.error };

  const assigned = await db.$transaction(async (tx) => {
    const liveRole = await tx.tenantRole.findFirst({ where: { id: role.id, code: role.code, companyId: session.tenantId!, deletedAt: null }, include: { permissions: true } });
    const grants = await loadDelegationGrants(session.tenantId!, session.sub, tx);
    if (!liveRole || !mayDelegatePermissions(grants, ["users.roles.manage"], TENANT_GRANT_SCOPE)
      || !mayDelegatePermissions(grants, liveRole.permissions.map((p) => p.permissionKey), normalized)) return false;
    await tx.userRoleAssignment.upsert({
      where: {
        userId_roleId_scopeType_scopeKey: {
          userId: user.id,
          roleId: role.id,
          scopeType: normalized.scopeType,
          scopeKey: scope.scopeKey,
        },
      },
      update: { revokedAt: null, expiresAt: null, scopeId: scope.scopeId, grantedByUserId: session.sub },
      create: {
        companyId: session.tenantId!,
        userId: user.id,
        roleId: role.id,
        scopeType: normalized.scopeType,
        scopeId: scope.scopeId,
        scopeKey: scope.scopeKey,
        grantedByUserId: session.sub,
      },
    });
    return true;
  });
  if (!assigned) return { ok: false, error: DELEGATION_DENIED };
  await logTenantEvent({
    companyId: session.tenantId!,
    actorId: session.sub,
    actorEmail: session.email,
    action: "ROLE_ASSIGNED",
    entityType: "User",
    entityId: user.id,
    afterData: { roleCode: role.code, scopeType: normalized.scopeType, scopeId: scope.scopeId },
  });
  revalidatePath("/access");
  return { ok: true };
}

export async function revokeRoleAssignmentAction(assignmentId: string) {
  const { session } = await requirePermission("users.roles.manage");
  const assignment = await db.userRoleAssignment.findFirst({
    where: { id: assignmentId, companyId: session.tenantId!, revokedAt: null },
    include: { user: true, role: true },
  });
  if (!assignment) return { ok: false, error: "Role assignment not found." };
  if (assignment.user.role === "COMPANY_OWNER" || assignment.role.code === "OWNER") {
    return { ok: false, error: "Primary owner access cannot be revoked here." };
  }
  await db.userRoleAssignment.update({ where: { id: assignment.id }, data: { revokedAt: new Date() } });
  await logTenantEvent({
    companyId: session.tenantId!,
    actorId: session.sub,
    actorEmail: session.email,
    action: "ROLE_REVOKED",
    entityType: "User",
    entityId: assignment.userId,
    afterData: { roleCode: assignment.role.code, assignmentId: assignment.id },
  });
  revalidatePath("/access");
  return { ok: true };
}

"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { hashInvitationToken } from "@/lib/auth/invitation-token";
import { isTenantOperationalState } from "@/lib/auth/subscription-state";
import { newPasswordSchema } from "@/lib/auth/password-policy";
import { loadDelegationGrants } from "@/lib/auth/delegation";
import { mayDelegatePermissions, normalizeRoleGrant, TENANT_GRANT_SCOPE } from "@/lib/auth/delegation-policy";
import {
  AUTH_NOTICE_MESSAGES_EN,
  authFailure,
  issueCode,
  type AuthErrorCode,
  type AuthNoticeCode,
} from "@/lib/auth/auth-errors";

const AcceptInviteSchema = z.object({
  token: z.string().min(20, "INVITE_INVALID").max(256, "INVITE_INVALID"),
  password: newPasswordSchema,
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  path: ["confirmPassword"],
  message: "PASSWORDS_DO_NOT_MATCH",
});

export type AcceptInviteState =
  | { ok: false; error?: string; errorCode?: AuthErrorCode }
  | { ok: true; message: string; noticeCode?: AuthNoticeCode; next?: string };

const OWNER_JOIN_BLOCKED_STATUSES = new Set(["SUSPENDED", "CANCELLED", "REJECTED"]);

function ownerCanJoin(tenant: { status: string; deletedAt: Date | null }) {
  return !tenant.deletedAt && !OWNER_JOIN_BLOCKED_STATUSES.has(tenant.status);
}

function deriveLegacyRole(roleCodes: string[]) {
  if (roleCodes.includes("OWNER")) return "COMPANY_OWNER" as const;
  if (roleCodes.includes("HR_ADMIN")) return "HR_ADMIN" as const;
  if (roleCodes.includes("BRANCH_MANAGER")) return "BRANCH_MANAGER" as const;
  return "EMPLOYEE" as const;
}

export async function acceptInviteAction(
  prev: AcceptInviteState,
  formData: FormData,
): Promise<AcceptInviteState> {
  const parsed = AcceptInviteSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return authFailure(issueCode(parsed.error.issues[0]?.message, "INVITE_INVALID"));

  const tokenHash = hashInvitationToken(parsed.data.token);
  const invitation = await db.userInvitation.findUnique({
    where: { tokenHash },
    include: {
      tenant: {
        include: {
          subscription: true,
        },
      },
      employee: true,
      roles: {
        include: { role: true },
      },
    },
  });

  if (!invitation || invitation.status !== "PENDING" || invitation.revokedAt) {
    return authFailure("INVITE_INVALID");
  }
  if (invitation.expiresAt <= new Date()) {
    await db.userInvitation.updateMany({
      where: { id: invitation.id, status: "PENDING" },
      data: { status: "EXPIRED" },
    });
    return authFailure("INVITE_EXPIRED");
  }
  if (invitation.roles.length === 0) {
    return authFailure("INVITE_NO_ROLE");
  }

  const roleCodes = invitation.roles.map((item) => item.role.code);
  const legacyRole = deriveLegacyRole(roleCodes);
  const isOwnerInvite = legacyRole === "COMPANY_OWNER";

  if (isOwnerInvite) {
    // Owner access is never granted by a tenant invitation. The only owner
    // invitation accepted is the first one a platform admin issues for a new
    // company (sales-led onboarding), while the company has no owner yet.
    // Any later change of owner goes through the ownership-transfer flow.
    const [issuedByPlatform, existingOwner, emailTaken] = await Promise.all([
      db.platformUser.findUnique({ where: { id: invitation.invitedByUserId }, select: { id: true } }),
      db.user.findFirst({ where: { companyId: invitation.companyId, role: "COMPANY_OWNER", deletedAt: null }, select: { id: true } }),
      db.user.findFirst({ where: { email: invitation.email.toLowerCase(), deletedAt: null }, select: { id: true } }),
    ]);
    if (!issuedByPlatform || existingOwner) return authFailure("INVITE_OWNER_TRANSFER");
    if (emailTaken) return authFailure("INVITE_EMAIL_EXISTS");
    // The owner may join before the first payment (to see the invoice), but
    // not a suspended, cancelled, rejected or deleted company.
    if (!ownerCanJoin(invitation.tenant)) return authFailure("INVITE_WORKSPACE_INACTIVE");
  } else if (!isTenantOperationalState(invitation.tenant)) {
    return authFailure("INVITE_WORKSPACE_INACTIVE");
  }

  const [existingUser, existingEmployeeAccount] = await Promise.all([
    db.user.findFirst({
      where: { companyId: invitation.companyId, email: invitation.email.toLowerCase(), deletedAt: null },
      select: { id: true },
    }),
    invitation.employeeId
      ? db.user.findFirst({ where: { companyId: invitation.companyId, employeeId: invitation.employeeId, deletedAt: null }, select: { id: true } })
      : Promise.resolve(null),
  ]);
  if (existingUser) return authFailure("INVITE_EMAIL_EXISTS");
  if (existingEmployeeAccount) return authFailure("INVITE_EMPLOYEE_HAS_ACCOUNT");
  if (invitation.employee && (invitation.employee.deletedAt || invitation.employee.companyId !== invitation.companyId)) {
    return authFailure("INVITE_EMPLOYEE_UNAVAILABLE");
  }

  const passwordHash = await hashPassword(parsed.data.password);
  try {
    await db.$transaction(async (tx) => {
      const freshInvite = await tx.userInvitation.findUnique({
        where: { id: invitation.id },
        include: { roles: { include: { role: { include: { permissions: true } } } } },
      });
      if (!freshInvite || freshInvite.status !== "PENDING" || freshInvite.revokedAt || freshInvite.expiresAt <= new Date()) {
        throw new Error("INVITATION_CLOSED");
      }
      if (isOwnerInvite) {
        const ownerNow = await tx.user.findFirst({
          where: { companyId: invitation.companyId, role: "COMPANY_OWNER", deletedAt: null },
          select: { id: true },
        });
        if (ownerNow) throw new Error("INVITATION_CLOSED");
      }

      // A pending link may outlive the inviter's role assignment or a role
      // definition may change. Recheck the live delegator and all grants in
      // the same transaction; owner onboarding remains its dedicated flow.
      let assignments = freshInvite.roles.map((assignment) => ({ roleId: assignment.roleId, scopeType: assignment.scopeType, scopeId: assignment.scopeId, scopeKey: assignment.scopeKey }));
      if (!isOwnerInvite) {
        const grants = await loadDelegationGrants(invitation.companyId, invitation.invitedByUserId, tx);
        if (!mayDelegatePermissions(grants, ["users.invite"], TENANT_GRANT_SCOPE) || !freshInvite.roles.length) throw new Error("INVITATION_CLOSED");
        assignments = freshInvite.roles.map((assignment) => {
          const role = assignment.role;
          const normalized = normalizeRoleGrant(role.code, { scopeType: assignment.scopeType, scopeId: assignment.scopeId });
          if (!normalized || role.companyId !== invitation.companyId || role.deletedAt || assignment.companyId !== invitation.companyId
            || !mayDelegatePermissions(grants, role.permissions.map((permission) => permission.permissionKey), normalized)) throw new Error("INVITATION_CLOSED");
          return { roleId: role.id, scopeType: normalized.scopeType, scopeId: normalized.scopeId, scopeKey: normalized.scopeId ?? "*" };
        });
      }

      const user = await tx.user.create({
        data: {
          companyId: invitation.companyId,
          email: invitation.email.toLowerCase(),
          passwordHash,
          name: invitation.name,
          role: legacyRole,
          status: "ACTIVE",
          forcePasswordChange: false,
          lastPasswordChangeAt: new Date(),
          employeeId: invitation.employeeId || null,
        },
      });

      await tx.userRoleAssignment.createMany({
        data: assignments.map((assignment) => ({
          companyId: invitation.companyId,
          userId: user.id,
          roleId: assignment.roleId,
          scopeType: assignment.scopeType,
          scopeId: assignment.scopeId,
          scopeKey: assignment.scopeKey,
          grantedByUserId: invitation.invitedByUserId,
        })),
        skipDuplicates: true,
      });

      if (invitation.employeeId) {
        await tx.employee.update({
          where: { id: invitation.employeeId, companyId: invitation.companyId },
          data: { userId: user.id },
        });
      }

      await tx.userInvitation.update({
        where: { id: invitation.id },
        data: {
          status: "ACCEPTED",
          acceptedByUserId: user.id,
          acceptedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: invitation.companyId,
          actorId: user.id,
          actorEmail: user.email,
          action: isOwnerInvite ? "OWNER_INVITATION_ACCEPTED" : "USER_INVITATION_ACCEPTED",
          entityType: "User",
          entityId: user.id,
          afterData: JSON.stringify({
            roleCodes,
            employeeId: invitation.employeeId,
          }),
        },
      });
    });
  } catch (error) {
    if (String(error).includes("INVITATION_CLOSED")) {
      return authFailure("INVITE_CLOSED");
    }
    if (String(error).includes("Unique constraint")) {
      return authFailure("INVITE_ALREADY_ACCEPTED");
    }
    console.error("[invite] acceptInviteAction failed", error);
    return authFailure("INVITE_FAILED");
  }

  return {
    ok: true,
    message: AUTH_NOTICE_MESSAGES_EN.INVITE_ACCEPTED,
    noticeCode: "INVITE_ACCEPTED",
    // A new owner signs in straight into the setup wizard (or billing, while
    // the first payment is pending: sign-in sends inactive owners there).
    next: isOwnerInvite ? "/onboarding" : undefined,
  };
}

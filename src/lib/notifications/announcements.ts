import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { isTenantOperationalState } from "@/lib/auth/subscription-state";
import { permissionsForLegacyRole } from "@/lib/auth/permission-catalog";

export const ANNOUNCEMENT_EVENTS = ["TENANT_ANNOUNCEMENT", "PLATFORM_ANNOUNCEMENT"] as const;
export const ANNOUNCEMENT_LIMIT = 5000;
export type AnnouncementKind = "tenant" | "platform";
export type AnnouncementRecipient = { id: string; companyId: string };

export const paidAnnouncementTenant = {
  deletedAt: null,
  status: "ACTIVE",
  subscription: { is: { status: "ACTIVE", plan: { isTrial: false } } },
} satisfies Prisma.TenantWhereInput;

export function announcementFingerprint(
  kind: AnnouncementKind, actorId: string, audience: string, title: string, body: string,
  recipients: AnnouncementRecipient[],
) {
  const ids = recipients.map(({ companyId, id }) => [companyId, id]).sort((a, b) =>
    a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  return createHash("sha256").update(JSON.stringify([kind, actorId, audience, title, body, ids])).digest("hex");
}

type Manager = { role: string; roleAssignments: {
  revokedAt: Date | null; expiresAt: Date | null; scopeType: string;
  role: { deletedAt: Date | null; permissions: { permissionKey: string }[] };
}[] };

export const announcementManagerSelect = {
  id: true, companyId: true, role: true,
  roleAssignments: { select: { revokedAt: true, expiresAt: true, scopeType: true,
    role: { select: { deletedAt: true, permissions: { select: { permissionKey: true } } } },
  } },
} satisfies Prisma.UserSelect;

export function canManageAnnouncements(user: Manager, now: Date) {
  if (user.role === "COMPANY_OWNER") return true;
  if (user.role !== "HR_ADMIN") return false;
  if (user.roleAssignments.length === 0) return permissionsForLegacyRole(user.role).includes("company.settings.manage");
  return user.roleAssignments.some((grant) => grant.scopeType === "TENANT" && !grant.revokedAt &&
    (!grant.expiresAt || grant.expiresAt > now) && !grant.role.deletedAt &&
    grant.role.permissions.some((permission) => permission.permissionKey === "company.settings.manage"));
}

export async function announcementAudience(
  db: Prisma.TransactionClient, kind: AnnouncementKind, tenantId: string | undefined, targetId: string, now: Date,
): Promise<AnnouncementRecipient[] | null> {
  if (kind === "tenant") {
    if (!tenantId) return null;
    if (targetId !== "all" && !await db.branch.findFirst({
      where: { id: targetId, companyId: tenantId, deletedAt: null, status: "ACTIVE" }, select: { id: true },
    })) return null;
    return db.user.findMany({
      where: {
        companyId: tenantId, status: "ACTIVE", deletedAt: null,
        employee: { is: { companyId: tenantId, deletedAt: null, status: "ACTIVE", ...(targetId === "all" ? {} : { branchId: targetId }) } },
      },
      select: { id: true, companyId: true },
      take: ANNOUNCEMENT_LIMIT + 1,
    });
  }

  const tenants = await db.tenant.findMany({
    where: { ...paidAnnouncementTenant, ...(targetId === "all" ? {} : { id: targetId }) },
    select: {
      deletedAt: true, status: true, subscription: {
        select: { status: true, trialEndsAt: true, graceEndsAt: true, currentPeriodEnd: true },
      },
      id: true,
    },
    take: ANNOUNCEMENT_LIMIT + 1,
  });
  const tenantIds = tenants.filter((tenant) => isTenantOperationalState(tenant, now)).map(({ id }) => id);
  if (targetId !== "all" && tenantIds.length === 0) return null;
  if (tenants.length > ANNOUNCEMENT_LIMIT) return null;

  const users = await db.user.findMany({
    where: { companyId: { in: tenantIds }, deletedAt: null, status: "ACTIVE", role: { in: ["COMPANY_OWNER", "HR_ADMIN"] } },
    select: announcementManagerSelect,
    take: ANNOUNCEMENT_LIMIT + 1,
  });
  if (users.length > ANNOUNCEMENT_LIMIT) return null;
  return users.filter((user) => canManageAnnouncements(user, now)).map(({ id, companyId }) => ({ id, companyId }));
}

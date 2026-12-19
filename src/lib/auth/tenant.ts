/**
 * Tenant access, subscription, feature, and plan-limit helpers.
 * These checks are server-only and should guard billable tenant resources.
 */

import { Prisma, type PrismaClient } from "@prisma/client";
import { db } from "@/lib/db";
import { requireTenantSession } from "./session";
import { isTenantOperationalState } from "./subscription-state";
import { employeeCap } from "@/lib/billing/seat-pricing";
import { safeTimeZone } from "@/lib/utils";

export async function getTenantId(): Promise<string> {
  const session = await requireTenantSession();
  return session.tenantId as string;
}

export async function getTenantContext(tenantId: string) {
  return db.tenant.findUnique({
    where: { id: tenantId },
    include: {
      subscription: { include: { plan: { include: { features: true } } } },
    },
  });
}

export type TenantContext = Awaited<ReturnType<typeof getTenantContext>>;

export async function requireActiveSubscription(tenantId: string): Promise<boolean> {
  const tenant = await getTenantContext(tenantId);
  return !!tenant && isTenantOperationalState(tenant);
}

export async function canUseFeature(tenantId: string, featureKey: string): Promise<boolean> {
  const tenant = await getTenantContext(tenantId);
  if (!tenant || !isTenantOperationalState(tenant) || !tenant.subscription) return false;
  return tenant.subscription.plan.features.some((feature) => feature.key === featureKey && feature.enabled);
}

async function countPlanResource(
  tx: Prisma.TransactionClient,
  tenantId: string,
  resource: "branches" | "employees" | "managers" | "kiosks",
) {
  if (resource === "branches") return tx.branch.count({ where: { companyId: tenantId, deletedAt: null } });
  if (resource === "employees") return tx.employee.count({ where: { companyId: tenantId, deletedAt: null } });
  if (resource === "managers") {
    return tx.user.count({
      where: {
        companyId: tenantId,
        deletedAt: null,
        status: { in: ["ACTIVE", "INVITED"] },
        role: { in: ["COMPANY_OWNER", "HR_ADMIN", "BRANCH_MANAGER"] },
      },
    });
  }
  return tx.kioskDevice.count({ where: { companyId: tenantId, status: "ACTIVE" } });
}

function planLimitForResource(
  plan: { maxBranches: number; maxEmployees: number; maxManagers: number; maxKiosks: number },
  subscription: { seats: number | null },
  resource: "branches" | "employees" | "managers" | "kiosks",
) {
  if (resource === "branches") return plan.maxBranches;
  // Per-employee subscriptions are capped by the paid seat count.
  if (resource === "employees") return employeeCap(subscription, plan);
  if (resource === "managers") return plan.maxManagers;
  return plan.maxKiosks;
}

export async function checkPlanLimit(
  tenantId: string,
  resource: "branches" | "employees" | "managers" | "kiosks",
): Promise<{ allowed: boolean; used: number; limit: number }> {
  const tenant = await getTenantContext(tenantId);
  const plan = tenant?.subscription?.plan;
  if (!tenant || !plan || !isTenantOperationalState(tenant)) return { allowed: false, used: 0, limit: 0 };
  const used = await countPlanResource(db, tenantId, resource);
  const limit = planLimitForResource(plan, tenant.subscription!, resource);
  return { allowed: used < limit, used, limit };
}

export async function withPlanLimit<T>(
  tenantId: string,
  resource: "branches" | "employees" | "managers" | "kiosks",
  action: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  return db.$transaction(async (tx) => {
    const tenant = await tx.tenant.findUnique({
      where: { id: tenantId },
      include: { subscription: { include: { plan: true } } },
    });
    const plan = tenant?.subscription?.plan;
    if (!tenant || !plan || !isTenantOperationalState(tenant)) {
      return { ok: false, error: "An active subscription is required." } as const;
    }

    const used = await countPlanResource(tx, tenantId, resource);
    const limit = planLimitForResource(plan, tenant.subscription!, resource);
    if (used >= limit) return { ok: false, error: `Plan limit reached (${limit} ${resource}).` } as const;

    const value = await action(tx);
    return { ok: true, value } as const;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export type TenantPrismaClient = PrismaClient;

/** The tenant's configured IANA time zone (Africa/Cairo when not set or invalid). */
export async function getTenantTimeZone(tenantId: string): Promise<string> {
  const settings = await db.companySettings.findUnique({ where: { companyId: tenantId }, select: { timezone: true } });
  return safeTimeZone(settings?.timezone);
}

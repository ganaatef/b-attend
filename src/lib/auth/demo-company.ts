/** The company behind "try the demo", when the platform owner chose one and it is running. */
import { db } from "@/lib/db";
import { isTenantOperationalState } from "@/lib/auth/subscription-state";

export async function demoVisitor() {
  const settings = await db.systemSetting.findUnique({ where: { isMain: true }, select: { demoTenantId: true } });
  if (!settings?.demoTenantId) return null;
  const tenant = await db.tenant.findUnique({ where: { id: settings.demoTenantId }, include: { subscription: true } });
  if (!tenant || !isTenantOperationalState(tenant)) return null;
  const owner = await db.user.findFirst({ where: { companyId: tenant.id, role: "COMPANY_OWNER", status: "ACTIVE", deletedAt: null }, select: { id: true, name: true, email: true, role: true } });
  return owner ? { tenantId: tenant.id, owner } : null;
}

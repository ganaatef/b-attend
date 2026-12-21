/** /kiosk/devices — register attendance tablets, switch them on/off, re-link them. */
import { getTranslations, getLocale } from "next-intl/server";
import { TabletSmartphone } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { PageHeader } from "@/components/app/PageHeader";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { DevicesClient } from "./DevicesClient";

export const dynamic = "force-dynamic";

export default async function KioskDevicesPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const scopes = await getPermissionAccessScopes({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "kiosk.manage" });
  const tenantWide = scopes.tenant;
  if (!tenantWide && scopes.branchIds.length === 0) return <NoAccess />;
  const branchFilter = tenantWide ? {} : { id: { in: scopes.branchIds } };
  const [branches, devices, settings] = await Promise.all([
    db.branch.findMany({ where: { companyId: session.tenantId, deletedAt: null, status: "ACTIVE", ...branchFilter }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.kioskDevice.findMany({
      where: { companyId: session.tenantId, status: "ACTIVE", ...(tenantWide ? {} : { branchId: { in: scopes.branchIds } }) },
      select: { id: true, name: true, branchId: true, enabled: true, lastSeenAt: true, createdAt: true, branch: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.companySettings.findUnique({ where: { companyId: session.tenantId }, select: { timezone: true } }),
  ]);
  const timeZone = settings?.timezone ?? "Africa/Cairo";
  const t = await getTranslations("kioskDevices");
  const locale = await getLocale();
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={t("title")} description={t("description")} icon={TabletSmartphone} />
      <DevicesClient
        branches={branches}
        devices={devices.map((d) => ({
          id: d.id,
          name: d.name,
          branchName: d.branch.name,
          enabled: d.enabled,
          lastSeen: d.lastSeenAt ? d.lastSeenAt.toLocaleString(locale === "ar" ? "ar-EG" : "en-GB", { timeZone, dateStyle: "medium", timeStyle: "short" }) : null,
        }))}
      />
    </div>
  );
}

/** /kiosk — server entry */
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { KioskPage } from "./KioskPage";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function KioskRoute({
  searchParams,
}: {
  searchParams: Promise<{ device?: string }>;
}) {
  const session = await getSession();
  if (!session?.tenantId) return <NoAccess />;
  const params = await searchParams;
  const deviceIdentifier = typeof params.device === "string" ? params.device.trim() : "";
  const branches = await db.branch.findMany({
    where: { companyId: session.tenantId, deletedAt: null, status: "ACTIVE" },
    orderBy: { name: "asc" },
  });
  const device = deviceIdentifier
    ? await db.kioskDevice.findFirst({ where: { deviceIdentifier, companyId: session.tenantId, status: "ACTIVE" }, select: { branchId: true } })
    : null;
  const manage = await evaluatePermission({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "kiosk.manage" });
  return <KioskPage branches={branches} deviceIdentifier={deviceIdentifier} deviceBranchId={device?.branchId} canManageDevices={manage.allowed} />;
}

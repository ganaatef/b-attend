/** /kiosk — server entry */
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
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
  return <KioskPage branches={branches} deviceIdentifier={deviceIdentifier} />;
}

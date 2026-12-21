/** /branches/[id] */
import Link from "next/link";
import { tenantToday } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { Building2, Users, CalendarClock } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { hasPermission } from "@/lib/auth/authorization";
import { BranchLocationForm } from "./BranchLocationForm";
import { BranchDetailsForm } from "./BranchDetailsForm";
import { PageHeader } from "@/components/app/PageHeader";
import { Building2 as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function BranchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTranslations("branches");
  const session = await getSession();
  if (!session?.tenantId) return <NoAccess />;
  const { id } = await params;
  const branch = await db.branch.findFirst({ where: { id, companyId: session.tenantId, deletedAt: null } });
  if (!branch) notFound();

  const today = tenantToday(await getCompanyTimeZone(session.tenantId));
  const [employees, schedulesToday, canManageBranch] = await Promise.all([
    db.employee.findMany({ where: { branchId: id, deletedAt: null }, include: { department: true } }),
    db.schedule.findMany({ where: { branchId: id, date: today.key }, include: { employee: true } }),
    hasPermission("branches.manage", { branchId: id }),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title={branch.name}
        description={<>{branch.code} · {branch.address ?? branch.city ?? t("noAddress")}</>}
        icon={PageIcon}
        back={{ href: "/branches", label: <><span className="rtl:hidden">←</span><span className="ltr:hidden">→</span> {t("title")}</> }}
      />
      <div className="ba-stagger grid gap-4 sm:grid-cols-3">
        <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">{t("geofenceRadius")}</p><p className="text-lg font-bold text-foreground">{t("geofenceMeters", { radius: branch.geofenceRadius })}</p></CardContent></Card>
        <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">{t("employeesLabel")}</p><p className="text-lg font-bold text-foreground">{employees.length}</p></CardContent></Card>
        <Card><CardContent className="pt-4"><p className="text-xs text-muted-foreground">{t("scheduledToday")}</p><p className="text-lg font-bold text-foreground">{schedulesToday.length}</p></CardContent></Card>
      </div>
      {canManageBranch && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-foreground">{t("detailsTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <BranchDetailsForm branchId={branch.id} name={branch.name} code={branch.code} address={branch.address} city={branch.city} area={branch.area} />
          </CardContent>
        </Card>
      )}
      {canManageBranch && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-foreground">{t("locationTitle")}</CardTitle>
            <p className="text-xs text-muted-foreground">{t("locationHelp")}</p>
          </CardHeader>
          <CardContent>
            <BranchLocationForm branchId={branch.id} latitude={branch.latitude} longitude={branch.longitude} geofenceRadius={branch.geofenceRadius} />
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("employeesAtBranch")}</CardTitle></CardHeader>
        <CardContent>
          {employees.length === 0 ? <EmptyState title={t("noEmployees")} icon={Users} /> : (
            <div className="grid gap-2 sm:grid-cols-2">
              {employees.map((e) => (
                <Link key={e.id} href={`/employees/${e.id}`} className="ba-row flex items-center justify-between px-3 py-2 text-sm">
                  <div><p className="font-medium text-foreground">{e.fullName}</p><p className="text-xs text-muted-foreground">{e.employeeCode} · {e.department?.name ?? "—"}</p></div>
                  <span className="text-xs text-muted-foreground">{e.jobTitle ?? "—"}</span>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

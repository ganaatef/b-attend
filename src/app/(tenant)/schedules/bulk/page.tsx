/** /schedules/bulk */
import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BulkScheduleForm } from "./BulkScheduleForm";
import { getTranslations } from "next-intl/server";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { hasTeamAccess, teamEmployeeScopeWhere } from "@/lib/auth/employee-directory-scope";
import { scheduleEmployeeSelect, scheduleBranchSelect, schedulePolicySelect } from "@/lib/schedules/web-scope";
import { PageHeader } from "@/components/app/PageHeader";
import { CalendarClock as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function BulkSchedulePage() {
  const t = await getTranslations("schedules");
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const companyId = session.tenantId;
  const [viewScope, manageScope] = await Promise.all([
    getPermissionAccessScopes({ companyId, userId: session.sub, legacyRole: session.role, permission: "schedules.team.view" }),
    getPermissionAccessScopes({ companyId, userId: session.sub, legacyRole: session.role, permission: "schedules.manage" }),
  ]);
  if (!hasTeamAccess(viewScope) || !hasTeamAccess(manageScope)) return <NoAccess />;
  const [employees, policies] = await Promise.all([
    db.employee.findMany({ where: { AND: [{ companyId, deletedAt: null }, teamEmployeeScopeWhere(viewScope), teamEmployeeScopeWhere(manageScope)] }, select: scheduleEmployeeSelect, orderBy: { fullName: "asc" } }),
    db.shiftPolicy.findMany({ where: { companyId }, select: schedulePolicySelect }),
  ]);
  const branchIds = [...new Set(employees.flatMap(e => e.branchId ? [e.branchId] : []))];
  const branches = await db.branch.findMany({ where: { companyId, deletedAt: null, id: { in: branchIds } }, select: scheduleBranchSelect });
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={t("bulkTitle")}
        description={t("bulkDescription")}
        icon={PageIcon}
        back={{ href: "/schedules", label: t("title") }}
      />
      <Card>
        <CardHeader><CardTitle className="text-sm font-semibold text-foreground">{t("generateCard")}</CardTitle></CardHeader>
        <CardContent><BulkScheduleForm branches={branches} employees={employees} policies={policies} /></CardContent>
      </Card>
    </div>
  );
}

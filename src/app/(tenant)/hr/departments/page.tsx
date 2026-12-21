/** /hr/departments — Department CRUD with safe delete */
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { hasHrPermission, getManagedBranchIds } from "@/lib/hr/permissions";
import { DepartmentNumberingForm } from "@/components/departments/DepartmentNumberingForm";
import { DepartmentNumberingEditor, DepartmentNumberingIntro, DepartmentNumberingSummary } from "@/components/departments/DepartmentNumberingSummary";
import { suggestEmployeeCodes } from "@/lib/employee-codes-server";
import { createHrDepartmentAction, deleteHrDepartmentAction, updateHrDepartmentCodesAction } from "../actions";
import { Trash2, FolderTree, Lock } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { FolderTree as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function HrDepartmentsPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "EMPLOYEE") return <NoAccess />;
  const tid = session.tenantId;
  const t = await getTranslations("hrDepartments");
  const th = await getTranslations("hrDashboard");

  const featureCheck = await canUseHrFeature(tid, "hr_core");
  if (!featureCheck.allowed) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Card className="border-dashed border-amber-300 bg-amber-50/40">
          <div className="pt-6 pb-6 text-center">
            <Lock className="mx-auto h-8 w-8 text-amber-500" />
            <h3 className="mt-2 text-sm font-semibold text-foreground">{th("requiresGrowthPlan")}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{th("upgradeMessage")}</p>
          </div>
        </Card>
      </div>
    );
  }

  const canManage = await hasHrPermission("MANAGE_DEPARTMENTS");
  if (!canManage) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Card className="border-dashed border-destructive/40">
          <div className="pt-6 pb-6 text-center">
            <h3 className="text-sm font-semibold text-foreground">{th("accessDenied")}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{th("noPermission")}</p>
          </div>
        </Card>
      </div>
    );
  }

  const [departments, nextCodes] = await Promise.all([
    db.department.findMany({
      where: { companyId: tid },
      include: { _count: { select: { employees: true } } },
      orderBy: { name: "asc" },
    }),
    suggestEmployeeCodes(tid),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("departmentCount", { count: departments.length })}
        icon={PageIcon}
      />

      <Card className="border-border p-4">
        <h2 className="mb-3 text-sm font-semibold text-foreground">{t("addDepartment")}</h2>
        <DepartmentNumberingIntro />
        <DepartmentNumberingForm action={createHrDepartmentAction} mode="create" idPrefix="new-hr-department" />
      </Card>

      <Card className="border-border">
        {departments.length === 0 ? (
          <EmptyState title={t("noDepartments")} icon={FolderTree} />
        ) : (
          <div className="divide-y divide-border/60">
            {departments.map((d) => (
              <div key={d.id} className="px-4 py-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div>
                      <p className="font-medium text-foreground">{d.name}</p>
                      <p className="text-xs text-muted-foreground">{t("employeesCount", { count: d._count.employees })}</p>
                      <DepartmentNumberingSummary department={d} nextCode={nextCodes[d.id]} />
                    </div>
                    {!d.active && <Badge variant="outline" className="text-xs">{t("inactive")}</Badge>}
                  </div>
                  <form action={async () => {
                    "use server";
                    const result = await deleteHrDepartmentAction(d.id);
                    if (result?.deactivated) {
                      console.log(result.message);
                    }
                  }}>
                    <Button type="submit" variant="ghost" size="sm" className="text-destructive">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </form>
                </div>
                <DepartmentNumberingEditor>
                  <DepartmentNumberingForm
                    action={updateHrDepartmentCodesAction.bind(null, d.id)}
                    mode="edit"
                    idPrefix={`hr-department-${d.id}`}
                    defaults={{ code: d.code, start: d.employeeCodeStart, end: d.employeeCodeEnd }}
                  />
                </DepartmentNumberingEditor>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

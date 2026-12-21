/** /departments */
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { DepartmentNumberingForm } from "@/components/departments/DepartmentNumberingForm";
import { DepartmentNumberingEditor, DepartmentNumberingIntro, DepartmentNumberingSummary } from "@/components/departments/DepartmentNumberingSummary";
import { suggestEmployeeCodes } from "@/lib/employee-codes-server";
import { deleteDepartmentAction, createDepartmentAction, updateDepartmentCodesAction } from "../actions";
import { Trash2, Layers } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { FolderTree as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function DepartmentsPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "EMPLOYEE") return <NoAccess />;
  const t = await getTranslations("departments");
  const [departments, nextCodes] = await Promise.all([
    db.department.findMany({
      where: { companyId: session.tenantId },
      include: { _count: { select: { employees: true } } },
      orderBy: { name: "asc" },
    }),
    suggestEmployeeCodes(session.tenantId),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title={t("title")}
        description={<>{departments.length} {t("title").toLowerCase()}.</>}
        icon={PageIcon}
      />
      <Card className="border-border p-4">
        <h2 className="mb-3 text-sm font-semibold text-foreground">{t("addDepartmentBtn")}</h2>
        <DepartmentNumberingIntro />
        <DepartmentNumberingForm action={createDepartmentAction} mode="create" idPrefix="new-department" />
      </Card>
      <Card className="border-border">
        {departments.length === 0 ? <EmptyState title={t("noDepartments")} icon={Layers} /> : (
          <div className="divide-y divide-border/60">
            {departments.map((d) => (
              <div key={d.id} className="px-4 py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-foreground">{d.name}</p>
                    <p className="text-xs text-muted-foreground">{d._count.employees} {t("employeesLabel")}</p>
                    <DepartmentNumberingSummary department={d} nextCode={nextCodes[d.id]} />
                  </div>
                  <form action={async () => { "use server"; await deleteDepartmentAction(d.id); }}>
                    <Button type="submit" variant="ghost" size="sm" className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
                  </form>
                </div>
                <DepartmentNumberingEditor>
                  <DepartmentNumberingForm
                    action={updateDepartmentCodesAction.bind(null, d.id)}
                    mode="edit"
                    idPrefix={`department-${d.id}`}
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

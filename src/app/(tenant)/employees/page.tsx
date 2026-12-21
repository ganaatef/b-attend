/** /employees */
import Link from "next/link";
import { db } from "@/lib/db";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { employeeDirectoryWhere, hasEmployeeCreationScope } from "@/lib/auth/employee-directory-scope";
import { loadEmployeeFormData } from "./form-data";
import { getSession } from "@/lib/auth/session";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { Users, Plus, FileSpreadsheet } from "lucide-react";
import { EmployeeForm } from "./EmployeeForm";
import { getTranslations, getLocale } from "next-intl/server";
import { employeeDisplayName } from "@/lib/employee-display";
import { getStatusLabel } from "@/lib/status-labels";
import { PageHeader } from "@/components/app/PageHeader";
import { Users as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function EmployeesPage() {
  const t = await getTranslations("employees");
  const locale = await getLocale();
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const identity = { companyId: session.tenantId, userId: session.sub, legacyRole: session.role };
  const [viewScopes, createScopes] = await Promise.all([
    getPermissionAccessScopes({ ...identity, permission: "employees.view" }),
    getPermissionAccessScopes({ ...identity, permission: "employees.create" }),
  ]);
  const where = employeeDirectoryWhere(identity.companyId, identity.userId, viewScopes);
  if (!where) return <NoAccess />;
  const [employees, formData] = await Promise.all([
    db.employee.findMany({ where, include: { branch: true, department: true }, orderBy: { employeeCode: "asc" } }),
    hasEmployeeCreationScope(createScopes) ? loadEmployeeFormData(identity.companyId, createScopes) : null,
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("count", { count: employees.length })}
        icon={PageIcon}
        actions={
          <>
            {formData && <Link href="/employees/import" className="ba-action"><FileSpreadsheet className="h-3.5 w-3.5" /> {t("importExcel")}</Link>}
            {formData && <Link href="/employees/new" className="ba-action"><Plus className="h-3.5 w-3.5" /> {t("newEmployee")}</Link>}
          </>
        }
      />
      {formData && <Card className="border-border p-4">
        <h2 className="mb-3 text-sm font-semibold text-foreground">{t("quickAdd")}</h2>
        <EmployeeForm {...formData} />
      </Card>}
      <Card className="border-border">
        {employees.length === 0 ? <EmptyState title={t("noEmployees")} icon={Users} /> : (
          <div className="ba-table-wrap">
            <table className="ba-table">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-start font-medium">{t("code")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("name")}</th>
                  <th className="hidden px-4 py-3 text-start font-medium sm:table-cell">{t("branch")}</th>
                  <th className="hidden px-4 py-3 text-start font-medium sm:table-cell">{t("department")}</th>
                  <th className="hidden px-4 py-3 text-start font-medium sm:table-cell">{t("jobTitle")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("status")}</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3"><Link href={`/employees/${e.id}`} className="font-medium text-brand-accent hover:underline">{e.employeeCode}</Link></td>
                    <td className="px-4 py-3"><p className="font-medium text-foreground">{employeeDisplayName(e, locale)}</p><p className="text-xs text-muted-foreground">{e.phone ?? "—"}</p></td>
                    <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">{e.branch?.name ?? "—"}</td>
                    <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">{e.department?.name ?? "—"}</td>
                    <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">{e.jobTitle ?? "—"}</td>
                    <td className="px-4 py-3"><Badge variant={e.status === "ACTIVE" ? "success" : "danger"}>{getStatusLabel(e.status, locale)}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

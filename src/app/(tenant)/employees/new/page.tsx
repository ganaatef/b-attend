/** /employees/new — full-page form */
import { notFound } from "next/navigation";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { hasEmployeeCreationScope } from "@/lib/auth/employee-directory-scope";
import { loadEmployeeFormData } from "../form-data";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmployeeForm } from "../EmployeeForm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/PageHeader";
import { Users as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function NewEmployeePage() {
  const t = await getTranslations("employees");
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const scopes = await getPermissionAccessScopes({
    companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "employees.create",
  });
  if (!hasEmployeeCreationScope(scopes)) notFound();
  const formData = await loadEmployeeFormData(session.tenantId, scopes);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={t("newEmployee")}
        icon={PageIcon}
        back={{ href: "/employees", label: t("backToList") }}
      />
      <Card>
        <CardHeader><CardTitle className="text-sm font-semibold text-foreground">{t("employeeDetails")}</CardTitle></CardHeader>
        <CardContent><EmployeeForm {...formData} /></CardContent>
      </Card>
    </div>
  );
}

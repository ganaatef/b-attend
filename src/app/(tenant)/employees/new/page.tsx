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

export const dynamic = "force-dynamic";

export default async function NewEmployeePage() {
  const t = await getTranslations("employees");
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return null;
  const scopes = await getPermissionAccessScopes({
    companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "employees.create",
  });
  if (!hasEmployeeCreationScope(scopes)) notFound();
  const formData = await loadEmployeeFormData(session.tenantId, scopes);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <Link href="/employees" className="text-xs text-muted-foreground hover:text-foreground">{t("backToList")}</Link>
        <h1 className="mt-1 text-lg font-bold text-foreground">{t("newEmployee")}</h1>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-sm font-semibold text-foreground">{t("employeeDetails")}</CardTitle></CardHeader>
        <CardContent><EmployeeForm {...formData} /></CardContent>
      </Card>
    </div>
  );
}

/** /employees/import — add many employees at once from an Excel file. */
import { getTranslations } from "next-intl/server";
import { FileSpreadsheet } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { hasEmployeeCreationScope } from "@/lib/auth/employee-directory-scope";
import { ImportClient } from "./ImportClient";

export const dynamic = "force-dynamic";

export default async function EmployeeImportPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const scopes = await getPermissionAccessScopes({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "employees.create" });
  if (!hasEmployeeCreationScope(scopes)) return <NoAccess />;
  const t = await getTranslations("employeeImport");
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title={t("title")} description={t("description")} icon={FileSpreadsheet} />
      <ImportClient />
    </div>
  );
}

/** /hr/documents/new — Add an employee document (with its scan). */
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { hasHrPermission } from "@/lib/hr/permissions";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { getLocale } from "next-intl/server";
import { documentChoices } from "@/lib/hr/employee-documents";
import NewDocumentForm from "./NewDocumentForm";

export const dynamic = "force-dynamic";

export default async function NewDocumentPage({ searchParams }: { searchParams: Promise<{ employeeId?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "EMPLOYEE" || session.role === "BRANCH_MANAGER") return <NoAccess />;
  if (!(await hasHrPermission("MANAGE_DOCUMENTS"))) return <NoAccess />;
  const employees = await db.employee.findMany({
    where: { companyId: session.tenantId, deletedAt: null, status: { not: "LEFT" } },
    select: { id: true, fullName: true, arabicName: true, employeeCode: true },
    orderBy: { fullName: "asc" },
    take: 2000,
  });
  const { employeeId } = await searchParams;
  const locale = await getLocale();
  const types = (await documentChoices(session.tenantId)).map((x) => ({ value: x.value, label: locale === "ar" ? x.ar : x.en }));
  return (
    <NewDocumentForm
      types={types}
      employees={employees.map((e) => ({ id: e.id, label: `${e.arabicName || e.fullName} (${e.employeeCode})` }))}
      defaultEmployeeId={employees.some((e) => e.id === employeeId) ? employeeId : undefined}
    />
  );
}

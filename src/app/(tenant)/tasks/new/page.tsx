/** /tasks/new — give a task to one employee in the manager's scope. */
import { getLocale, getTranslations } from "next-intl/server";
import { ListPlus } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { assignableEmployees } from "@/lib/tasks/service";
import { PageHeader } from "@/components/app/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { tenantToday } from "@/lib/time/tenant-time";
import { NewTaskForm } from "./NewTaskForm";

export const dynamic = "force-dynamic";

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<{ employee?: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const actor = { companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email };
  const employees = await assignableEmployees(actor);
  const t = await getTranslations("tasks");
  const locale = await getLocale();
  if (employees.length === 0) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title={t("newTask")} icon={ListPlus} />
        <Card><CardContent className="p-6"><EmptyState title={t("noAssignable")} description={t("noAssignableHint")} icon={ListPlus} /></CardContent></Card>
      </div>
    );
  }
  const options = employees.map((e) => ({
    id: e.id,
    name: (locale === "ar" && e.arabicName) || e.fullName,
    code: e.employeeCode,
    division: e.division?.name ?? null,
    branch: e.branch?.name ?? null,
    department: e.department?.name ?? null,
  }));
  const today = tenantToday(await getCompanyTimeZone(session.tenantId)).ymd;
  const preselect = (await searchParams).employee;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t("newTask")} description={t("newTaskSubtitle")} icon={ListPlus} />
      <Card><CardContent className="pt-5"><NewTaskForm employees={options} minDate={today} preselect={options.some((o) => o.id === preselect) ? preselect : undefined} /></CardContent></Card>
    </div>
  );
}

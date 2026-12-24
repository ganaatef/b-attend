/** /tasks/checklists/new — a work checklist for one or more employees. */
import { getLocale, getTranslations } from "next-intl/server";
import { CheckCheck } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { assignableEmployees } from "@/lib/tasks/service";
import { PageHeader } from "@/components/app/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { ChecklistForm } from "../ChecklistForm";

export const dynamic = "force-dynamic";

export default async function NewChecklistPage({ searchParams }: { searchParams: Promise<{ employee?: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const [people, t, locale, { employee }] = await Promise.all([
    assignableEmployees({ companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email }), getTranslations("tasks"), getLocale(), searchParams,
  ]);
  const options = people.map((e) => ({ id: e.id, name: (locale === "ar" && e.arabicName) || e.fullName, code: e.employeeCode, division: e.division?.name ?? null, branch: e.branch?.name ?? null, department: e.department?.name ?? null }));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t("checklistNew")} description={t("checklistsSubtitle")} icon={CheckCheck} />
      <Card><CardContent className="pt-5">
        {options.length === 0
          ? <EmptyState title={t("noAssignable")} description={t("noAssignableHint")} icon={CheckCheck} />
          : <ChecklistForm employees={options} preselect={options.some((o) => o.id === employee) ? employee : undefined} />}
      </CardContent></Card>
    </div>
  );
}

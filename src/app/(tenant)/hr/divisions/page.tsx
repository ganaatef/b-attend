/** /hr/divisions — directorates (إدارات): manager, branches, departments, people. */
import { getTranslations } from "next-intl/server";
import { Network } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { PageHeader } from "@/components/app/PageHeader";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { CreateDivisionForm, DivisionEditor } from "./DivisionsClient";

export const dynamic = "force-dynamic";

export default async function DivisionsPage() {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const companyId = session.tenantId;
  const allowed = await evaluatePermission({ companyId, userId: session.sub, legacyRole: session.role, permission: "departments.manage" });
  if (!allowed.allowed) return <NoAccess />;
  const t = await getTranslations("divisions");
  const [divisions, branches, departments, users, employees] = await Promise.all([
    db.division.findMany({
      where: { companyId },
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: { branches: { select: { branchId: true } }, departments: { select: { id: true } }, _count: { select: { employees: true } } },
    }),
    db.branch.findMany({ where: { companyId, deletedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.department.findMany({ where: { companyId, active: true }, select: { id: true, name: true, divisionId: true }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { companyId, status: "ACTIVE", deletedAt: null }, select: { id: true, name: true, email: true, role: true }, orderBy: { name: "asc" } }),
    db.employee.findMany({
      where: { companyId, deletedAt: null, status: "ACTIVE" },
      select: { id: true, fullName: true, arabicName: true, employeeCode: true, divisionId: true, branch: { select: { name: true } }, department: { select: { name: true, divisionId: true } } },
      orderBy: { fullName: "asc" },
      take: 3000,
    }),
  ]);
  const people = employees.map((e) => ({
    id: e.id,
    name: e.arabicName || e.fullName,
    code: e.employeeCode,
    branch: e.branch?.name ?? null,
    department: e.department?.name ?? null,
    divisionId: e.divisionId,
    lockedTo: e.department?.divisionId ?? null,
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title={t("title")} description={t("subtitle")} icon={Network} />
      <Card className="border-border p-4">
        <h2 className="mb-3 text-sm font-semibold text-foreground">{t("add")}</h2>
        <CreateDivisionForm />
      </Card>
      {divisions.length === 0 ? (
        <Card className="p-6"><EmptyState title={t("empty")} description={t("emptyHint")} icon={Network} /></Card>
      ) : (
        divisions.map((d) => (
          <DivisionEditor
            key={d.id}
            division={{ id: d.id, name: d.name, code: d.code, description: d.description, managerUserId: d.managerUserId, active: d.active, branchIds: d.branches.map((b) => b.branchId), departmentIds: d.departments.map((x) => x.id), employeeCount: d._count.employees }}
            branches={branches}
            departments={departments.map((x) => ({ id: x.id, name: x.name, elsewhere: x.divisionId !== null && x.divisionId !== d.id ? divisions.find((o) => o.id === x.divisionId)?.name ?? null : null }))}
            users={users.map((u) => ({ id: u.id, label: `${u.name} · ${u.email}` }))}
            people={people}
          />
        ))
      )}
    </div>
  );
}

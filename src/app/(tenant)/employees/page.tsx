import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Smartphone, Users as PageIcon } from "lucide-react";
import { formatDayKey } from "@/lib/time/tenant-time";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 100;

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; page?: string }> }) {
  const params = await searchParams;
  const archive = params.view === "archive";
  const q = (params.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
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
  const contains = { contains: q, mode: "insensitive" as const };
  const listed = { AND: [where, { status: archive ? "LEFT" as const : { not: "LEFT" as const } }, ...(q ? [{ OR: [{ fullName: contains }, { arabicName: contains }, { employeeCode: contains }, { phone: contains }, { jobTitle: contains }] }] : [])] };
  const [employees, found, formData, currentCount, archiveCount] = await Promise.all([
    db.employee.findMany({ where: listed, include: { branch: true, department: true }, orderBy: archive ? { endDate: "desc" } : { employeeCode: "asc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.employee.count({ where: listed }),
    !archive && hasEmployeeCreationScope(createScopes) ? loadEmployeeFormData(identity.companyId, createScopes) : null,
    db.employee.count({ where: { AND: [where, { status: { not: "LEFT" } }] } }),
    db.employee.count({ where: { AND: [where, { status: "LEFT" }] } }),
  ]);

  const pageHref = (to: number) => `/employees?${new URLSearchParams({ ...(archive ? { view: "archive" } : {}), ...(q ? { q } : {}), page: String(to) })}`;

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("count", { count: found })}
        icon={PageIcon}
        actions={
          <>
            {session.role === "COMPANY_OWNER" && <Link href="/employees/accounts" className="ba-action"><Smartphone className="h-3.5 w-3.5" /> {t("appAccounts")}</Link>}
            {formData && <Link href="/employees/import" className="ba-action"><FileSpreadsheet className="h-3.5 w-3.5" /> {t("importExcel")}</Link>}
            {formData && <Link href="/employees/new" className="ba-action"><Plus className="h-3.5 w-3.5" /> {t("newEmployee")}</Link>}
          </>
        }
      />
      <nav className="flex flex-wrap gap-x-6 gap-y-2 border-b border-border">
        {[false, true].map((x) => (
          <Link key={String(x)} href={x ? "/employees?view=archive" : "/employees"} aria-current={archive === x ? "page" : undefined} className={`-mb-px border-b-2 px-1 pb-3 pt-1 text-[15px] font-semibold ${archive === x ? "border-[#1565c0] text-[#1565c0]" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{t(x ? "archiveTab" : "currentTab")} ({x ? archiveCount : currentCount})</Link>
        ))}
      </nav>
      {archive && <p className="text-sm text-muted-foreground">{t("archiveHint")}</p>}
      {formData && <Card className="border-border p-4">
        <h2 className="mb-3 text-sm font-semibold text-foreground">{t("quickAdd")}</h2>
        <EmployeeForm {...formData} />
      </Card>}
      {(q || (archive ? archiveCount : currentCount) > 20) && (
        <form className="flex flex-wrap gap-2" role="search">
          {archive && <input type="hidden" name="view" value="archive" />}
          <Input name="q" type="search" defaultValue={q} aria-label={t("search")} placeholder={t("search")} className="min-w-0 flex-1 max-w-md" />
          <Button type="submit" variant="outline">{t("searchButton")}</Button>
        </form>
      )}
      <Card className="border-border">
        {employees.length === 0 ? <EmptyState title={t(q ? "searchEmpty" : archive ? "archiveEmpty" : "noEmployees")} icon={Users} /> : (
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
                    <td className="px-4 py-3"><Badge variant={e.status === "ACTIVE" ? "success" : "danger"}>{getStatusLabel(e.status, locale)}</Badge>{archive && e.endDate && <p className="mt-1 text-xs text-muted-foreground">{t("leftOn", { date: formatDayKey(e.endDate, locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric" }) })}</p>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {found > PAGE_SIZE && (
        <nav className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={pageHref(page - 1)} className="font-medium underline">{t("previousPage")}</Link> : <span />}
          <span className="tabular-nums text-muted-foreground">{t("pageOf", { page, pages: Math.ceil(found / PAGE_SIZE) })}</span>
          {page * PAGE_SIZE < found ? <Link href={pageHref(page + 1)} className="font-medium underline">{t("nextPage")}</Link> : <span />}
        </nav>
      )}
    </div>
  );
}

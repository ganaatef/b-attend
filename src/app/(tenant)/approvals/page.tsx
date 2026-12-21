/** /approvals — list of approval requests for managers/HR. */
import Link from "next/link";
import { db } from "@/lib/db";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { getSession } from "@/lib/auth/session";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { CheckSquare } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { displayApprovalType } from "@/lib/locale-display";
import { getLocaleCode } from "@/lib/locale";
import { formatDayKey, formatTenantDate } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { PageHeader } from "@/components/app/PageHeader";
import { CheckSquare as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

const statusBadge = (s: string, locale: string) => {
  if (s === "PENDING") return <Badge variant="secondary" className="border-amber-600/25 bg-amber-50 text-amber-900">{getStatusLabel(s, locale)}</Badge>;
  if (s === "APPROVED") return <Badge variant="default" className="border-emerald-600/20 bg-emerald-50 text-emerald-800">{getStatusLabel(s, locale)}</Badge>;
  if (s === "REJECTED") return <Badge variant="destructive" className="text-xs">{getStatusLabel(s, locale)}</Badge>;
  return <Badge variant="outline" className="text-xs">{getStatusLabel(s, locale)}</Badge>;
};

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  // Approvers see the requests inside their attendance.approve scope: the
  // whole company, their branches, or their departments.
  const scopes = await getPermissionAccessScopes({
    companyId: session.tenantId,
    userId: session.sub,
    legacyRole: session.role,
    permission: "attendance.approve",
  });
  if (!scopes.tenant && scopes.branchIds.length === 0 && scopes.departmentIds.length === 0) return <NoAccess />;
  const t = await getTranslations("approvals");
  const locale = await getLocaleCode();
  const params = await searchParams;
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const where: any = { companyId: session.tenantId };
  if (params.status) where.status = params.status;

  if (!scopes.tenant) {
    where.OR = [
      ...(scopes.branchIds.length ? [{ branchId: { in: scopes.branchIds } }] : []),
      ...(scopes.departmentIds.length ? [{ employee: { departmentId: { in: scopes.departmentIds } } }] : []),
    ];
  }

  const requests = await db.approvalRequest.findMany({
    where,
    include: { employee: true, branch: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const statuses = ["ALL", "PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("requests", { count: requests.length })}
        icon={PageIcon}
      />
      <Link href="/missions" className="flex items-center justify-between rounded-xl border border-border bg-card/70 px-3 py-2.5 text-sm transition-colors hover:bg-muted/40">
        <span><span className="block font-medium text-foreground">{t("missionsLink")}</span><span className="block text-xs text-muted-foreground">{t("missionsLinkDesc")}</span></span>
        <span aria-hidden className="text-muted-foreground rtl:rotate-180">→</span>
      </Link>
      <div className="flex flex-wrap gap-1.5">
        {statuses.map((s) => {
          const active = (params.status ?? "ALL") === s || (s === "ALL" && !params.status);
          const label = s === "ALL" ? t("all") : s === "PENDING" ? t("pending") : s === "APPROVED" ? t("approved") : s === "REJECTED" ? t("rejected") : s === "CANCELLED" ? t("cancelled") : s;
          return <Link key={s} href={s === "ALL" ? "/approvals" : `/approvals?status=${s}`} className="ba-pill" data-active={active} aria-current={active ? "page" : undefined}>{label}</Link>;
        })}
      </div>
      <Card className="border-border">
        {requests.length === 0 ? <EmptyState title={t("noApprovals")} icon={CheckSquare} /> : (
          <div className="ba-table-wrap">
            <table className="ba-table">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-start font-medium">{t("employee")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("type")}</th>
                  <th className="hidden px-4 py-3 text-start font-medium sm:table-cell">{t("date")}</th>
                  <th className="hidden px-4 py-3 text-start font-medium sm:table-cell">{t("reason")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("status")}</th>
                  <th className="hidden px-4 py-3 text-start font-medium sm:table-cell">{t("created")}</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3"><Link href={`/employees/${r.employeeId}`} className="font-medium text-foreground hover:text-brand-accent">{r.employee?.fullName}</Link><p className="text-xs text-muted-foreground">{r.branch?.name ?? "—"}</p></td>
                    <td className="px-4 py-3"><Badge variant="outline" className="text-xs">{displayApprovalType(r.type, locale)}</Badge></td>
                    <td className="hidden px-4 py-3 text-xs text-muted-foreground sm:table-cell"><bdi dir="ltr">{r.date ? formatDayKey(r.date, locale === "ar" ? "ar-EG" : "en-US", { year: "numeric", month: "numeric", day: "numeric" }) : "—"}</bdi></td>
                    <td className="hidden px-4 py-3 text-xs text-muted-foreground sm:table-cell max-w-xs truncate">{r.reason}</td>
                    <td className="px-4 py-3">{statusBadge(r.status, locale)}</td>
                    <td className="hidden px-4 py-3 text-xs text-muted-foreground sm:table-cell"><bdi dir="ltr">{formatTenantDate(r.createdAt, timeZone, locale === "ar" ? "ar-EG" : "en-US", { year: "numeric", month: "numeric", day: "numeric" })}</bdi></td>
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

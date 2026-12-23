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
import { dayKeyFromYmd, formatDayKey, formatTenantDate, formatTenantTime } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { PageHeader } from "@/components/app/PageHeader";
import { CheckSquare as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { hasTeamAccess } from "@/lib/auth/employee-directory-scope";
import { CLOCK_FIX_TYPES } from "@/lib/attendance/clock-fix-decisions";
import { managerInboxPage, managerScopes } from "@/lib/mobile/manager";
import { InboxTable, type InboxRow } from "./InboxTable";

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
  if (!hasTeamAccess(scopes)) return <NoAccess />;
  const t = await getTranslations("approvals");
  const locale = await getLocaleCode();
  const params = await searchParams;
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const where: any = { companyId: session.tenantId };
  const statuses = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;
  const status = statuses.find((x) => x === params.status) ?? "PENDING";
  where.status = status;

  if (!scopes.tenant) {
    where.OR = [
      ...(scopes.branchIds.length ? [{ branchId: { in: scopes.branchIds } }] : []),
      ...(scopes.departmentIds.length ? [{ employee: { departmentId: { in: scopes.departmentIds } } }] : []),
      ...(scopes.divisionIds?.length ? [{ employee: { divisionId: { in: scopes.divisionIds } } }] : []),
      ...(scopes.employeeIds?.length ? [{ employeeId: { in: scopes.employeeIds } }] : []),
    ];
    if (scopes.superiorIds?.length) where.NOT = { employeeId: { in: scopes.superiorIds } };
  }

  // Waiting: every kind of request in one list (the same list the staff app shows).
  const self = await db.employee.findFirst({ where: { companyId: session.tenantId, userId: session.sub, deletedAt: null }, select: { id: true } });
  const actor = { companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email, employeeId: self?.id ?? "" };
  const { items: inbox, more } = status === "PENDING" ? await managerInboxPage(actor, await managerScopes(actor)) : { items: [], more: false };
  if (status === "PENDING") where.type = { notIn: ["OVERTIME", ...CLOCK_FIX_TYPES] };
  const requests = await db.approvalRequest.findMany({
    where,
    include: { employee: true, branch: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const people = inbox.length
    ? await db.employee.findMany({ where: { companyId: session.tenantId, id: { in: [...new Set(inbox.map((x) => x.employee.id))] } }, select: { id: true, employeeCode: true, branch: { select: { name: true } } } })
    : [];
  // One kind of digits on the page: counts and hours are 0-9.
  const dtLocale = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const day = (ymd: string) => formatDayKey(dayKeyFromYmd(ymd), dtLocale, { weekday: "long", day: "numeric", month: "long" });
  const time = (iso: string | null | undefined) => (iso ? formatTenantTime(new Date(iso), timeZone, dtLocale) : null);
  const rows: InboxRow[] = inbox.map((x) => {
    const p = people.find((e) => e.id === x.employee.id);
    return {
      id: x.id, kind: x.kind,
      name: (locale === "ar" && x.employee.arabicName) || x.employee.name,
      code: p?.employeeCode ?? "", place: [x.employee.jobTitle, p?.branch?.name].filter(Boolean).join(" · "),
      employeeId: x.employee.id,
      date: x.date ? (x.endDate && x.endDate !== x.date ? `${day(x.date)} ← ${day(x.endDate)}` : day(x.date)) : null,
      created: formatTenantDate(new Date(x.createdAt), timeZone, dtLocale, { day: "numeric", month: "long" }),
      clockIn: time(x.day?.clockIn ?? x.fix?.clockIn), clockOut: x.kind === "CLOCK_FIX" ? time(x.fix?.at) : time(x.day?.clockOut),
      minutes: x.minutes ?? null, days: x.days ?? null,
      amount: x.amount ? `${x.amount.toLocaleString(dtLocale)} ${locale === "ar" && (x.currency ?? "EGP") === "EGP" ? "ج.م" : x.currency ?? ""}` : null,
      leaveType: (locale === "ar" && x.leaveTypeAr) || x.leaveType || null,
      other: x.location ?? x.swap?.colleague ?? (x.device ? (x.device.current ? t("deviceSwap", { next: x.device.label ?? "—", current: x.device.current }) : x.device.label) : null), reason: x.reason, documentId: x.document?.id ?? null,
      worked: x.workedDays?.map((d) => formatDayKey(dayKeyFromYmd(d), dtLocale, { day: "numeric", month: "long" })).join(locale === "ar" ? "، " : ", ") ?? null,
      step: x.kind === "OVERTIME" && x.steps === 2 ? (x.step ?? 1) : null, firstApprover: x.firstApprover ?? null,
      href: x.kind === "OVERTIME" || x.kind === "CLOCK_FIX" ? `/approvals/${x.id}` : null,
    };
  });

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader title={t("title")} description={status === "PENDING" ? t("waitingCount", { count: rows.length + requests.length }) : t("requests", { count: requests.length })} icon={PageIcon} />
      <nav className="flex gap-6 overflow-x-auto border-b border-border" aria-label={t("status")}>
        {statuses.map((s) => (
          <Link key={s} href={s === "PENDING" ? "/approvals" : `/approvals?status=${s}`} aria-current={s === status ? "page" : undefined}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-1 pb-3 pt-1 text-[15px] font-semibold transition-colors ${s === status ? "border-[#1565c0] text-[#1565c0]" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {t(s === "PENDING" ? "pending" : s === "APPROVED" ? "approved" : s === "REJECTED" ? "rejected" : "cancelled")}
            {s === "PENDING" && status === "PENDING" ? <span className="rounded-full bg-[#1565c0]/10 px-2 py-0.5 text-xs font-bold">{rows.length + requests.length}</span> : null}
          </Link>
        ))}
      </nav>
      {more && <p role="status" className="text-sm text-muted-foreground">{t("moreWaiting")}</p>}
      {status === "PENDING" && (rows.length > 0 || requests.length === 0) ? <InboxTable rows={rows} /> : null}
      {requests.length > 0 || status !== "PENDING" ? (
        <Card className="border-border">
          {requests.length === 0 ? <EmptyState title={t("noApprovals")} icon={CheckSquare} /> : (
            <div className="ba-table-wrap">
              <table className="ba-table">
                <thead>
                  <tr>
                    <th className="px-4 py-3 text-start font-medium">{t("employee")}</th>
                    <th className="px-4 py-3 text-start font-medium">{t("type")}</th>
                    <th className="px-4 py-3 text-start font-medium">{t("date")}</th>
                    <th className="hidden px-4 py-3 text-start font-medium md:table-cell">{t("reason")}</th>
                    <th className="px-4 py-3 text-start font-medium">{t("status")}</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {requests.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3"><Link href={`/employees/${r.employeeId}`} className="font-semibold text-foreground hover:text-brand-accent">{(locale === "ar" && r.employee?.arabicName) || r.employee?.fullName}</Link><p className="text-xs text-muted-foreground">#{r.employee?.employeeCode}{r.branch ? ` · ${r.branch.name}` : ""}</p></td>
                      <td className="px-4 py-3 text-sm">{displayApprovalType(r.type, locale)}{r.type === "OVERTIME" && (r.approvedMinutes ?? r.proposedMinutes) ? <p className="text-xs text-muted-foreground">{t("otMinutes", { minutes: r.approvedMinutes ?? r.proposedMinutes ?? 0 })}</p> : null}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{r.date ? formatDayKey(r.date, dtLocale, { day: "numeric", month: "long" }) : "—"}</td>
                      <td className="hidden max-w-xs truncate px-4 py-3 text-sm text-muted-foreground md:table-cell">{r.managerNotes || r.reason}</td>
                      <td className="px-4 py-3">{statusBadge(r.status, locale)}</td>
                      <td className="px-4 py-3 text-end"><Link href={`/approvals/${r.id}`} className="text-sm font-semibold text-[#1565c0] hover:underline">{t("open")}</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}
    </div>
  );
}

/** /approvals — list of approval requests for managers/HR. */
import Link from "next/link";
import { db } from "@/lib/db";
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
import { legacyApprovalWhere } from "@/lib/approvals/legacy-scope";
import { INBOX_KINDS } from "@/lib/approvals/inbox-batch";
import { inboxDateWindow, inboxEmployeeSearch, INBOX_PAGE_SIZE, readInboxCursor, writeInboxCursor } from "@/lib/approvals/inbox-filters";
import { isYmd } from "@/lib/time/tenant-time";

export const dynamic = "force-dynamic";

const statusBadge = (s: string, locale: string) => {
  if (s === "PENDING") return <Badge variant="secondary" className="border-amber-600/25 bg-amber-50 text-amber-900">{getStatusLabel(s, locale)}</Badge>;
  if (s === "APPROVED") return <Badge variant="default" className="border-emerald-600/20 bg-emerald-50 text-emerald-800">{getStatusLabel(s, locale)}</Badge>;
  if (s === "REJECTED") return <Badge variant="destructive" className="text-xs">{getStatusLabel(s, locale)}</Badge>;
  return <Badge variant="outline" className="text-xs">{getStatusLabel(s, locale)}</Badge>;
};

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ status?: string; month?: string; date?: string; q?: string; kind?: string; after?: string; legacyPage?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const self = await db.employee.findFirst({ where: { companyId: session.tenantId, userId: session.sub, deletedAt: null }, select: { id: true } });
  const actor = { companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email, employeeId: self?.id ?? "" };
  const manager = await managerScopes(actor);
  if (![manager.overtime, manager.leave, manager.advances, manager.swaps].some(hasTeamAccess)) return <NoAccess />;
  const t = await getTranslations("approvals");
  const locale = await getLocaleCode();
  const params = await searchParams;
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const statuses = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;
  const status = statuses.find((x) => x === params.status) ?? "PENDING";
  const month = typeof params.month === "string" && /^\d{4}-\d{2}$/.test(params.month) && isYmd(params.month + "-01") ? params.month : "";
  const date = isYmd(params.date) ? params.date : "";
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const kind = status === "PENDING" ? INBOX_KINDS.find(k => k === params.kind) : undefined;
  const legacyOnly = status === "PENDING" && params.kind === "LEGACY";
  const after = readInboxCursor(typeof params.after === "string" ? params.after : undefined);
  const range = inboxDateWindow(month, date, timeZone);
  const legacyPage = Math.min(10_000, Math.max(1, /^\d+$/.test(params.legacyPage ?? "") ? Number(params.legacyPage) || 1 : 1));
  const href = (changes: Record<string, string | undefined>) => {
    const p = new URLSearchParams({ status, ...(month ? { month } : {}), ...(date ? { date } : {}), ...(query ? { q: query } : {}), ...(kind || legacyOnly ? { kind: kind ?? "LEGACY" } : {}), ...Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)) });
    for (const [key, value] of Object.entries(changes)) if (!value) p.delete(key);
    return `/approvals?${p}`;
  };
  // Typed pending requests are authorized and filtered before a stable cursor page.
  // Legacy requests have their own pagination; history currently contains legacy
  // requests only, called out explicitly so a typed request isn't presumed lost.
  const { items: inbox, more, next } = status === "PENDING" && !legacyOnly
    ? await managerInboxPage(actor, manager, { ...range, query, kind, after, limit: INBOX_PAGE_SIZE })
    : { items: [], more: false, next: undefined };
  const [linkedUser, linkedEmployees] = await Promise.all([
    db.user.findFirst({ where: { companyId: session.tenantId, id: session.sub }, select: { employeeId: true } }),
    db.employee.findMany({ where: { companyId: session.tenantId, userId: session.sub }, select: { id: true } }),
  ]);
  const ownIds = [...new Set([self?.id, linkedUser?.employeeId, ...linkedEmployees.map(e => e.id)].filter((id): id is string => Boolean(id)))];
  const where = legacyApprovalWhere(session.tenantId, manager.overtime, manager.leave);
  where.status = status;
  where.employee = { companyId: session.tenantId, deletedAt: null, ...inboxEmployeeSearch(query) };
  where.createdAt = { ...(range.from ? { gte: range.from } : {}), ...(range.until ? { lt: range.until } : {}) };
  if (status === "PENDING") {
    where.type = { notIn: ["OVERTIME", ...CLOCK_FIX_TYPES] };
    where.employeeId = { notIn: ownIds };
    where.AND = [{ OR: [{ requestedById: null }, { requestedById: { not: session.sub } }] }];
  }
  const canListLegacy = status !== "PENDING" || !kind;
  const [requests, legacyCount, people, branches] = await Promise.all([
    canListLegacy ? db.approvalRequest.findMany({ where, include: { employee: { select: { id: true, fullName: true, arabicName: true, employeeCode: true } }, branch: { select: { name: true } } }, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (legacyPage - 1) * INBOX_PAGE_SIZE, take: INBOX_PAGE_SIZE }) : [],
    canListLegacy ? db.approvalRequest.count({ where }) : 0,
    inbox.length ? db.employee.findMany({ where: { companyId: session.tenantId, id: { in: [...new Set(inbox.map(x => x.employee.id))] } }, select: { id: true, employeeCode: true, branch: { select: { name: true } } } }) : [],
    db.branch.findMany({ where: { companyId: session.tenantId, id: { in: inbox.flatMap(x => x.branchId ? [x.branchId] : []) } }, select: { id: true, name: true } }),
  ]);
  // One kind of digits on the page: counts and hours are 0-9.
  const dtLocale = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const day = (ymd: string) => formatDayKey(dayKeyFromYmd(ymd), dtLocale, { weekday: "long", day: "numeric", month: "long" });
  const time = (iso: string | null | undefined) => (iso ? formatTenantTime(new Date(iso), timeZone, dtLocale) : null);
  const rows: InboxRow[] = inbox.map((x) => {
    const p = people.find((e) => e.id === x.employee.id);
    return {
      id: x.id, kind: x.kind,
      name: (locale === "ar" && x.employee.arabicName) || x.employee.name,
      code: p?.employeeCode ?? "", place: [x.employee.jobTitle, x.branchId ? branches.find(b => b.id === x.branchId)?.name : p?.branch?.name].filter(Boolean).join(" · "),
      employeeId: x.employee.id,
      date: x.date ? (x.endDate && x.endDate !== x.date ? `${day(x.date)} ← ${day(x.endDate)}` : day(x.date)) : null,
      created: formatTenantDate(new Date(x.createdAt), timeZone, dtLocale, { day: "numeric", month: "long" }),
      clockIn: time(x.fix?.type === "MANUAL_CLOCK_IN" ? x.fix.at : x.day?.clockIn ?? x.fix?.clockIn), clockOut: x.kind === "CLOCK_FIX" && x.fix?.type !== "MANUAL_CLOCK_IN" ? time(x.fix?.at) : time(x.day?.clockOut),
      invalidClockFix: x.kind === "CLOCK_FIX" && !x.fix?.at,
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
      <PageHeader title={t("title")} description={status === "PENDING" ? t("waitingForMeDesc") : t("historyLegacyDesc")} icon={PageIcon} />
      <nav className="flex gap-6 overflow-x-auto border-b border-border" aria-label={t("status")}>
        {statuses.map((s) => (
          <Link key={s} href={href({ status: s, kind: undefined })} aria-current={s === status ? "page" : undefined}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-1 pb-3 pt-1 text-[15px] font-semibold transition-colors ${s === status ? "border-[#1565c0] text-[#1565c0]" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {t(s === "PENDING" ? "waitingForMe" : s === "APPROVED" ? "approved" : s === "REJECTED" ? "rejected" : "cancelled")}

          </Link>
        ))}
      </nav>
      <form action="/approvals" method="get" className="grid gap-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-2 lg:grid-cols-5">
        <input type="hidden" name="status" value={status} />
        <label className="space-y-1 text-sm">{t("searchInbox")}<input name="q" defaultValue={query} maxLength={80} className="block h-10 w-full rounded-md border border-input bg-background px-3" /></label>
        <label className="space-y-1 text-sm">{t("submittedMonth")}<input type="month" name="month" defaultValue={month} className="block h-10 w-full rounded-md border border-input bg-background px-2" /></label>
        <label className="space-y-1 text-sm">{t("submittedDate")}<input type="date" name="date" defaultValue={date} className="block h-10 w-full rounded-md border border-input bg-background px-2" /></label>
        {status === "PENDING" && <label className="space-y-1 text-sm">{t("type")}<select name="kind" defaultValue={kind ?? (legacyOnly ? "LEGACY" : "")} className="block h-10 w-full rounded-md border border-input bg-background px-3"><option value="">{t("all")}</option>{INBOX_KINDS.map(k => <option key={k} value={k}>{t(`kind_${k}`)}</option>)}<option value="LEGACY">{t("legacyRequests")}</option></select></label>}
        <div className="flex items-end gap-2"><button className="h-10 rounded-md bg-[#1565c0] px-4 font-semibold text-white" type="submit">{t("applyFilters")}</button><Link href={`/approvals?status=${status}`} className="flex h-10 items-center text-sm underline">{t("clearFilters")}</Link></div>
        <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-5">{t("submittedDateHint")}</p>
      </form>
      {status === "PENDING" && !legacyOnly && <>
        <p className="text-sm text-muted-foreground">{t("pageRows", { count: rows.length })}</p>
        <InboxTable key={JSON.stringify([query, month, date, kind, after])} rows={rows} filtered={Boolean(query || month || date || kind || after || legacyCount)} />
        {(more || after) && <div className="flex flex-wrap items-center gap-3 text-sm">
          {after && <Link className="font-semibold underline" href={href({})}>{t("firstPage")}</Link>}
          {next && <Link className="rounded-md border border-border px-4 py-2 font-semibold" href={href({ after: writeInboxCursor(next) })}>{t("nextPage")}</Link>}
        </div>}
      </>}
      {canListLegacy && (requests.length > 0 || legacyOnly || status !== "PENDING" || legacyCount > 0) ? (
        <Card className="border-border">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3"><span className="font-semibold">{t("legacyRequests")}</span><span className="text-sm text-muted-foreground">{t("legacyCount", { count: legacyCount })}</span></div>
          {requests.length === 0 ? <EmptyState title={t("noMatch")} icon={CheckSquare} /> : (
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
          {(legacyPage > 1 || legacyPage * INBOX_PAGE_SIZE < legacyCount) && <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-3 text-sm">
            {legacyPage > 1 && <Link className="font-semibold underline" href={href({ legacyPage: String(legacyPage - 1), after: params.after })}>{t("prevPage")}</Link>}
            {legacyPage * INBOX_PAGE_SIZE < legacyCount && <Link className="font-semibold underline" href={href({ legacyPage: String(legacyPage + 1), after: params.after })}>{t("nextPage")}</Link>}
          </div>}
        </Card>
      ) : null}
    </div>
  );
}

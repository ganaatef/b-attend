/** /notifications — the signed-in user's in-app notifications (newest first). */
import { getLocale, getTranslations } from "next-intl/server";
import { Bell, CheckCheck, ChevronLeft, Clock3, XCircle } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { formatDateTime } from "@/lib/utils";
import { dayKeyFromYmd, formatDayKey, wallTime } from "@/lib/time/tenant-time";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { markAllNotificationsReadAction, openNotificationAction } from "./actions";
import { AnnouncementComposer } from "@/components/notifications/AnnouncementComposer";
import { REQUEST_EVENTS } from "@/lib/notifications/request-events";
import { penaltyLabel } from "@/lib/hr/penalty-policy";
import { evaluatePermission } from "@/lib/auth/authorization";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

/** Investigations and phones: the subject, then who or which phone. */
const CASE_EVENTS = ["INVESTIGATION_OPENED", "INVESTIGATION_REFERRED", "INVESTIGATION_QUESTION", "INVESTIGATION_ANSWERED", "INVESTIGATION_CLOSED", "EMPLOYEE_SUSPENDED", "DEVICE_MISUSE"];
const KNOWN = new Set([...CASE_EVENTS, "TASK_COMMENTED", "TASK_EDITED", "PENALTY_STATEMENT_ASKED", ...REQUEST_EVENTS, "CLOCK_OUT_REQUESTED", "CLOCK_FIX_APPROVED", "CLOCK_FIX_REJECTED", "OVERTIME_REQUESTED", "OVERTIME_AWAITING_HR", "OVERTIME_APPROVED", "OVERTIME_REJECTED", "SHIFT_SWAP_ASKED", "SHIFT_SWAP_ACCEPTED", "SHIFT_SWAP_DECLINED", "SHIFT_SWAP_TO_APPROVE", "SHIFT_SWAP_APPROVED", "SHIFT_SWAP_REJECTED", "TASK_ASSIGNED", "TASK_DUE_SOON", "TASK_SUBMITTED", "TASK_CHANGES_REQUESTED", "TASK_APPROVED", "TASK_CLOSED_NOT_DONE", "TASK_CANCELLED"]);

function parseBody(body: string): { minutes?: number; notes?: string | null; comment?: string; date?: string; time?: string; endDate?: string; days?: number; amount?: number; title?: string; device?: string; owner?: string } {
  try {
    const value = JSON.parse(body);
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

export default async function NotificationsPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const t = await getTranslations("notifications");
  const locale = await getLocale();
  const dtLocale = locale === "ar" ? "ar-EG" : "en-GB";
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const items = await db.notification.findMany({
    where: { companyId: session.tenantId, userId: session.sub, channel: "IN_APP" },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const canAnnounce = session.role === "COMPANY_OWNER" || (session.role === "HR_ADMIN" && (await evaluatePermission({
    companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "company.settings.manage",
  })).allowed);
  const branches = canAnnounce ? await db.branch.findMany({
    where: { companyId: session.tenantId, deletedAt: null, status: "ACTIVE" },
    select: { id: true, name: true }, orderBy: { name: "asc" },
  }) : [];
  const shortDay = (ymd?: string) => (ymd ? formatDayKey(dayKeyFromYmd(ymd), dtLocale, { day: "numeric", month: "long" }) : null);
  // Requests: who (for the decider), what, when and the reason given.
  const requestLine = (event: string, who: string, body: ReturnType<typeof parseBody>) => [
    event.endsWith("_REQUESTED") || event === "PENALTY_STATEMENT_ASKED" || CASE_EVENTS.includes(event) ? who : null,
    body.owner ? t("deviceOwner", { name: body.owner }) : null,
    body.device,
    body.title,
    body.endDate && body.endDate !== body.date ? `${shortDay(body.date)} ← ${shortDay(body.endDate)}` : shortDay(body.date),
    event.startsWith("PENALTY_") && body.days !== undefined ? penaltyLabel(body.days, locale === "ar") : null,
    body.amount ? body.amount.toLocaleString(dtLocale) : null,
    body.notes,
  ].filter(Boolean).join(" · ") || null;
  const unread = items.filter((item) => !item.isRead).length;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("title")} description={t("subtitle")} icon={Bell}>
        {unread > 0 ? (
          <form action={markAllNotificationsReadAction}>
            <Button type="submit" variant="outline" size="sm"><CheckCheck className="h-4 w-4" />{t("markAllRead")}</Button>
          </form>
        ) : null}
      </PageHeader>
      {canAnnounce && <AnnouncementComposer kind="tenant" locale={locale === "ar" ? "ar" : "en"} options={branches} />}
      {items.length === 0 ? (
        <Card className="p-6"><EmptyState title={t("empty")} /></Card>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => {
            const event = item.eventType && KNOWN.has(item.eventType) ? item.eventType : null;
            const body = parseBody(item.body);
            const title = event ? t(event) : item.title || t("GENERIC");
            const detail = event === "OVERTIME_REQUESTED" || event === "OVERTIME_AWAITING_HR"
              ? t("OVERTIME_REQUESTED_BODY", { name: item.title, minutes: body.minutes ?? 0 })
              : event === "OVERTIME_APPROVED"
                ? t("OVERTIME_APPROVED_BODY", { minutes: body.minutes ?? 0 })
                : event === "OVERTIME_REJECTED"
                  ? t("OVERTIME_REJECTED_BODY", { notes: body.notes ?? "—" })
                  : event?.startsWith("SHIFT_SWAP") ? null
                    // Tasks: the task title, plus the reviewer's or assignee's comment.
                    : event?.startsWith("TASK_") ? [item.title, body.comment].filter(Boolean).join(" — ")
                    : event === "CLOCK_OUT_REQUESTED"
                      ? t("CLOCK_OUT_REQUESTED_BODY", { name: item.title, date: body.date ? formatDayKey(dayKeyFromYmd(body.date), dtLocale, { day: "numeric", month: "long" }) : "—", time: wallTime(body.time, dtLocale) })
                      : event && (event === "PENALTY_STATEMENT_ASKED" || CASE_EVENTS.includes(event) || (REQUEST_EVENTS as readonly string[]).includes(event)) ? requestLine(event, item.title, body)
                      : event?.startsWith("CLOCK_FIX_") ? null
                        // Data saved for the app is never shown as text.
                        : item.body.trim().startsWith("{") ? null : item.body;
            const bad = Boolean(event?.endsWith("_REJECTED")) || event === "PENALTY_APPROVED" || event === "CLOCK_FIX_REJECTED" || event === "OVERTIME_REJECTED" || event === "TASK_CHANGES_REQUESTED" || event === "TASK_CANCELLED" || event === "TASK_CLOSED_NOT_DONE";
            const good = (Boolean(event?.endsWith("_APPROVED")) && event !== "PENALTY_APPROVED") || event === "CLOCK_FIX_APPROVED" || event === "OVERTIME_APPROVED" || event === "TASK_APPROVED";
            const Icon = bad ? XCircle : good ? CheckCheck : Clock3;
            const tone = bad ? "text-destructive bg-destructive/10" : good ? "text-emerald-700 bg-emerald-50" : "text-[#0b5cab] bg-[#1e88e5]/10";
            return (
              <li key={item.id}>
                <form action={openNotificationAction}>
                  <input type="hidden" name="id" value={item.id} />
                  <button
                    type="submit"
                    className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-start shadow-[var(--shadow-card)] transition-colors hover:bg-muted/50 ${item.isRead ? "border-border/70 bg-card" : "border-[#1e88e5]/35 bg-[#1e88e5]/[0.04]"}`}
                  >
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tone}`}><Icon className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="text-[15px] font-bold text-foreground">{title}</span>
                        {!item.isRead ? <span className="rounded-full bg-destructive px-2 py-0.5 text-[11px] font-bold text-white">{t("unread")}</span> : null}
                      </span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">{detail}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">{formatDateTime(item.createdAt, locale === "ar" ? "ar-EG" : "en-GB", timeZone)}</span>
                    </span>
                    {item.link ? <ChevronLeft className="mt-2 h-4 w-4 shrink-0 text-muted-foreground ltr:rotate-180" aria-label={t("open")} /> : null}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

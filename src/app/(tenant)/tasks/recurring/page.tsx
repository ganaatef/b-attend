/** /tasks/recurring — recurring tasks (pause / resume) and saved task templates. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Repeat, Trash2 } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { listRecurrences, listTemplates } from "@/lib/tasks/recurrence";
import { hasTeamScope, loadTaskScopes } from "@/lib/tasks/access";
import { remindDueTasksSoon } from "@/lib/tasks/reminders-trigger";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/app/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { deleteTemplateAction, recurrenceActiveAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function RecurringTasksPage() {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const actor = { companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email };
  const scopes = await loadTaskScopes(actor);
  if (!hasTeamScope(scopes.manage)) return <NoAccess />;
  remindDueTasksSoon(session.tenantId);
  const [t, locale, schedules, templates] = await Promise.all([getTranslations("tasks"), getLocale(), listRecurrences(actor), listTemplates(session.tenantId)]);
  const creators = new Map((await db.user.findMany({ where: { id: { in: [...new Set(schedules.map((s) => s.createdByUserId))] }, companyId: session.tenantId }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u.name || u.email]));
  const pattern = (s: (typeof schedules)[number]) =>
    s.frequency === "DAILY" ? t("repeat_DAILY")
      : s.frequency === "WEEKLY" ? `${t("repeat_WEEKLY")}: ${(s.weekdays ?? "").split(",").filter(Boolean).map((d) => t(`day_${d}` as never)).join("، ")}`
        : t("repeatMonthly", { day: s.monthDay ?? 1 });
  const name = (p: { fullName: string; arabicName: string | null }) => (locale === "ar" && p.arabicName) || p.fullName;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("recurringTitle")} description={t("recurringSubtitle")} icon={Repeat} />
      <div className="flex justify-end">
        <Link href="/tasks/new" className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground">{t("newTask")}</Link>
      </div>
      <Card>
        <CardContent className="divide-y divide-border/60 p-0">
          {schedules.length === 0 && <div className="p-6"><EmptyState title={t("noRecurring")} description={t("noRecurringHint")} icon={Repeat} /></div>}
          {schedules.map((s) => (
            <div key={s.id} className="flex flex-wrap items-start gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground">{s.title} {!s.active && <span className="ms-1 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">{t("paused")}</span>}</p>
                <p className="text-sm text-muted-foreground">{pattern(s)} · {t("dueAtTime", { time: s.dueTime })}{s.endYmd ? ` · ${t("until", { date: s.endYmd })}` : ""}</p>
                <p className="text-xs text-muted-foreground">{s.people.map(name).join("، ") || "—"}</p>
                <p className="text-xs text-muted-foreground">{t("setBy", { name: creators.get(s.createdByUserId) ?? "—" })}{s.lastGeneratedYmd ? ` · ${t("lastRun", { date: s.lastGeneratedYmd })}` : ""}</p>
                {s.lastError && <p className="text-xs text-destructive">{t.has(`error_${s.lastError}` as never) ? t(`error_${s.lastError}` as never) : t("error_GENERIC")}</p>}
              </div>
              <form action={recurrenceActiveAction}>
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="active" value={s.active ? "false" : "true"} />
                <button type="submit" className="h-9 rounded-md border border-border px-3 text-sm font-semibold hover:bg-muted">{s.active ? t("pause") : t("resume")}</button>
              </form>
            </div>
          ))}
        </CardContent>
      </Card>
      <h2 className="pt-2 text-base font-bold text-foreground">{t("templatesTitle")}</h2>
      <Card>
        <CardContent className="divide-y divide-border/60 p-0">
          {templates.length === 0 && <p className="p-4 text-sm text-muted-foreground">{t("noTemplates")}</p>}
          {templates.map((tp) => (
            <div key={tp.id} className="flex items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground">{tp.name}</p>
                <p className="truncate text-sm text-muted-foreground">{tp.title}{tp.checklist.length ? ` · ${t("stepsCount", { count: tp.checklist.length })}` : ""}</p>
              </div>
              {(tp.createdByUserId === session.sub || scopes.manage.tenant) && (
                <form action={deleteTemplateAction}>
                  <input type="hidden" name="id" value={tp.id} />
                  <button type="submit" aria-label={t("deleteTemplate")} className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-destructive hover:bg-muted"><Trash2 className="h-4 w-4" /></button>
                </form>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

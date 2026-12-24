/** /tasks/checklists — the work checklists of the people this manager manages, with today's progress. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckCheck, Plus } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { closePastChecklists, listChecklists } from "@/lib/tasks/checklists";
import { generateRecurringTasks } from "@/lib/tasks/recurrence";
import { remindDueTasksSoon } from "@/lib/tasks/reminders-trigger";
import { PageHeader } from "@/components/app/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function ChecklistsPage() {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  await closePastChecklists({ companyId: session.tenantId });
  await generateRecurringTasks({ companyId: session.tenantId, limit: 40 });
  const lists = await listChecklists({ companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email });
  if (!lists) return <NoAccess />;
  remindDueTasksSoon(session.tenantId);
  const [t, locale] = await Promise.all([getTranslations("tasks"), getLocale()]);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("checklistsTitle")} description={t("checklistsSubtitle")} icon={CheckCheck}>
        <Link href="/tasks/checklists/new" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
          <Plus className="h-4 w-4" />{t("checklistNew")}
        </Link>
      </PageHeader>
      <Card>
        <CardContent className="divide-y divide-border/60 p-0">
          {lists.length === 0 && <div className="p-6"><EmptyState title={t("checklistsEmpty")} description={t("checklistsEmptyHint")} icon={CheckCheck} /></div>}
          {lists.map((c) => (
            <Link key={c.id} href={`/tasks/checklists/${c.id}`} className={`flex items-center gap-4 p-4 hover:bg-muted/40 ${c.active ? "" : "opacity-60"}`}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground">{locale === "ar" ? c.employee.name : c.employee.nameEn}</p>
                <p className="truncate text-sm text-muted-foreground">{c.title}</p>
              </div>
              {!c.active ? <span className="text-sm text-muted-foreground">{t("checklistStopped")}</span>
                : c.today ? (
                  <div className="w-28 shrink-0">
                    <p className={`text-end text-sm font-semibold tabular-nums ${c.today.state === "DONE" ? "text-green-700" : "text-foreground"}`}>{c.today.state === "DONE" ? t("checklistDone") : `${c.today.done}/${c.today.total}`}</p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${c.today.state === "DONE" ? "bg-green-600" : "bg-primary"}`} style={{ width: `${(c.today.done / Math.max(1, c.today.total)) * 100}%` }} /></div>
                  </div>
                ) : <span className="text-sm text-muted-foreground">{t("checklistNoToday")}</span>}
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

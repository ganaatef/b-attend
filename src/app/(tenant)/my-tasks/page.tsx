/** /my-tasks — the signed-in employee's tasks, phone-first. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ListTodo } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { listMyTasks } from "@/lib/tasks/service";
import { generateRecurringTasks } from "@/lib/tasks/recurrence";
import { remindDueTasksSoon } from "@/lib/tasks/reminders-trigger";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { formatDateTime } from "@/lib/utils";
import { PageHeader } from "@/components/app/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { OverdueBadge, TaskPriorityBadge, TaskStatusBadge } from "@/components/tasks/TaskBadges";

export const dynamic = "force-dynamic";

export default async function MyTasksPage() {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const me = await db.user.findFirst({ where: { id: session.sub, companyId: session.tenantId }, select: { employee: { select: { id: true } } } });
  if (me?.employee) await generateRecurringTasks({ companyId: session.tenantId, checklistsOf: me.employee.id });
  const { open, closed, checklists } = await listMyTasks({ companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email });
  remindDueTasksSoon(session.tenantId);
  const t = await getTranslations("tasks");
  const locale = await getLocale();
  const lc = locale === "ar" ? "ar-EG" : "en-GB";
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const row = (task: (typeof open)[number]) => (
    <li key={task.id}>
      <Link href={`/my-tasks/${task.id}`} className="block rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)] transition-colors hover:bg-muted/40">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <TaskStatusBadge status={task.status} />
          <TaskPriorityBadge priority={task.priority} />
          {task.overdue && <OverdueBadge />}
          {task.checklistTotal > 0 && <span className="text-xs tabular-nums text-muted-foreground">☑ {task.checklistDone}/{task.checklistTotal}</span>}
        </div>
        <p className="font-semibold text-foreground">{task.title}</p>
        <p className={`mt-1 text-xs ${task.overdue ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
          {task.dueAt ? t("dueOn", { when: formatDateTime(task.dueAt, lc, timeZone) }) : t("noDue")}
        </p>
      </Link>
    </li>
  );
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t("myTitle")} description={t("mySubtitle")} icon={ListTodo} />
      {checklists.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-muted-foreground">{t("checklistMine")}</h2>
          <ul className="space-y-2.5">{checklists.map(({ checklist, ...task }) => row({ ...task, checklistDone: checklist.filter((i) => i.done).length, checklistTotal: checklist.length }))}</ul>
        </section>
      )}
      {open.length === 0 ? (
        <Card><CardContent className="p-6"><EmptyState title={t("emptyMine")} icon={ListTodo} /></CardContent></Card>
      ) : (
        <ul className="space-y-2.5">{open.map(row)}</ul>
      )}
      {closed.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-muted-foreground">{t("closedRecently")}</h2>
          <ul className="space-y-2.5 opacity-80">{closed.map(row)}</ul>
        </section>
      )}
    </div>
  );
}

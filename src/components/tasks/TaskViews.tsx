/** The team's tasks as a board by status, and as a month calendar by due day. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import type { listTeamTasks } from "@/lib/tasks/service";
import { TASK_STATUSES } from "@/lib/tasks/workflow";
import { addDaysYmd, dayKeyFromYmd, formatDayKey, tenantYmd } from "@/lib/time/tenant-time";
import { OutcomeBadge, OverdueBadge, TaskPriorityBadge } from "./TaskBadges";

type Row = NonNullable<Awaited<ReturnType<typeof listTeamTasks>>>["tasks"][number];
const OPEN = ["ASSIGNED", "IN_PROGRESS", "SUBMITTED", "CHANGES_REQUESTED"];

export async function TaskBoard({ tasks, timeZone }: { tasks: Row[]; timeZone: string }) {
  const [t, locale] = await Promise.all([getTranslations("tasks"), getLocale()]);
  const lc = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const columns = TASK_STATUSES.filter((s) => OPEN.includes(s) || tasks.some((task) => task.status === s));
  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {columns.map((status) => {
        const rows = tasks.filter((task) => task.status === status);
        return (
          <section key={status} className="w-72 shrink-0 rounded-2xl bg-muted/60 p-3">
            <h2 className="mb-3 flex items-center justify-between px-1 text-sm font-bold text-foreground">{t(`status_${status}` as never)}<span className="tabular-nums text-muted-foreground">{rows.length}</span></h2>
            <ul className="space-y-2">
              {rows.map((task) => (
                <li key={task.id}>
                  <Link href={`/tasks/${task.id}`} className="block space-y-2 rounded-xl border border-border bg-card p-3 hover:border-[#1565c0]/50">
                    <p className="font-semibold leading-snug text-foreground">{task.title}</p>
                    <p className="text-xs text-muted-foreground">{(locale === "ar" && task.assignee.arabicName) || task.assignee.fullName}{task.project ? ` · ${task.project.name}` : ""}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <TaskPriorityBadge priority={task.priority} />{task.overdue && <OverdueBadge />}{task.status === "SUBMITTED" && task.lastOutcome && <OutcomeBadge outcome={task.lastOutcome} />}
                      {task.checklistTotal > 0 && <span className="text-xs tabular-nums text-muted-foreground">{task.checklistDone}/{task.checklistTotal}</span>}
                    </div>
                    {task.dependsOn && OPEN.includes(task.dependsOn.status) && <p className="text-xs font-semibold text-amber-800">{t("waitingFor", { title: task.dependsOn.title })}</p>}
                    {task.dueAt && <p className="text-xs text-muted-foreground">{formatDayKey(dayKeyFromYmd(tenantYmd(task.dueAt, timeZone)), lc, { weekday: "short", day: "numeric", month: "long" })}</p>}
                  </Link>
                </li>
              ))}
              {rows.length === 0 && <li className="px-1 pb-2 text-xs text-muted-foreground">{t("columnEmpty")}</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export async function TaskCalendar({ tasks, timeZone, month, today, hrefFor }: { tasks: Row[]; timeZone: string; month: string; today: string; hrefFor: (month: string) => string }) {
  const [t, locale] = await Promise.all([getTranslations("tasks"), getLocale()]);
  const lc = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const first = `${month}-01`;
  // Weeks start on Saturday.
  const start = addDaysYmd(first, -((dayKeyFromYmd(first).getUTCDay() + 1) % 7));
  const next = addDaysYmd(`${month}-28`, 4).slice(0, 7);
  const days: string[] = [];
  for (let day = start; day < `${next}-01` || days.length % 7 !== 0; day = addDaysYmd(day, 1)) days.push(day);
  const byDay = new Map<string, Row[]>();
  for (const task of tasks) if (task.dueAt) { const key = tenantYmd(task.dueAt, timeZone); byDay.set(key, [...(byDay.get(key) ?? []), task]); }
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <Link href={hrefFor(addDaysYmd(first, -1).slice(0, 7))} className="ba-action ba-action--ghost">{t("prevMonth")}</Link>
        <p className="font-bold text-foreground">{formatDayKey(dayKeyFromYmd(first), lc, { month: "long", year: "numeric" })}</p>
        <Link href={hrefFor(next)} className="ba-action ba-action--ghost">{t("nextMonth")}</Link>
      </div>
      <div className="overflow-x-auto">
        <div className="grid min-w-[760px] grid-cols-7 gap-px overflow-hidden rounded-2xl border border-border bg-border">
          {days.slice(0, 7).map((d) => <p key={d} className="bg-card px-2 py-2 text-xs font-semibold text-muted-foreground">{formatDayKey(dayKeyFromYmd(d), lc, { weekday: "long" })}</p>)}
          {days.map((d) => (
            <div key={d} className={`min-h-24 space-y-1 p-1.5 ${d.startsWith(month) ? "bg-card" : "bg-muted/40"}`}>
              <p className={`text-xs tabular-nums ${d === today ? "font-bold text-[#1565c0]" : "text-muted-foreground"}`}>{Number(d.slice(8))}</p>
              {(byDay.get(d) ?? []).slice(0, 4).map((task) => (
                <Link key={task.id} href={`/tasks/${task.id}`} title={`${task.title} · ${(locale === "ar" && task.assignee.arabicName) || task.assignee.fullName}`} className={`block truncate rounded-md px-1.5 py-1 text-xs font-medium ${task.overdue ? "bg-red-50 text-red-800" : OPEN.includes(task.status) ? "bg-[#1565c0]/10 text-[#0b4f94]" : "bg-muted text-muted-foreground line-through"}`}>{task.title}</Link>
              ))}
              {(byDay.get(d)?.length ?? 0) > 4 && <p className="text-xs text-muted-foreground">+{byDay.get(d)!.length - 4}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

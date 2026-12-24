/** /tasks — managers: team tasks with counts, overdue, and filters. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { AlarmClock, BarChart3, CheckCheck, Repeat, CheckCircle2, ClipboardCheck, FolderKanban, ListChecks, Plus, RotateCcw, Timer, XCircle } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { listTeamTasks } from "@/lib/tasks/service";
import { teamEmployeeWhere } from "@/lib/tasks/access";
import { remindDueTasksSoon } from "@/lib/tasks/reminders-trigger";
import { TASK_PRIORITIES, TASK_STATUSES } from "@/lib/tasks/workflow";
import { PageHeader } from "@/components/app/PageHeader";
import { StatCard, StatGrid } from "@/components/app/StatCard";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { OutcomeBadge, OverdueBadge, TaskPriorityBadge, TaskStatusBadge } from "@/components/tasks/TaskBadges";
import { TaskBoard, TaskCalendar } from "@/components/tasks/TaskViews";
import { listProjects } from "@/lib/tasks/projects";
import { tenantToday } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Search = { employee?: string; division?: string; department?: string; branch?: string; status?: string; priority?: string; due?: string; closed?: string; project?: string; view?: string; month?: string };

export default async function TasksPage({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const actor = { companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email };
  const sp = await searchParams;
  const view = sp.view === "board" || sp.view === "calendar" ? sp.view : "list";
  const today = tenantToday(await getCompanyTimeZone(session.tenantId)).ymd;
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? "") ? sp.month! : today.slice(0, 7);
  const result = await listTeamTasks(actor, {
    projectId: sp.project || undefined,
    month: view === "calendar" ? month : undefined,
    employeeId: sp.employee || undefined,
    divisionId: sp.division || undefined,
    departmentId: sp.department || undefined,
    branchId: sp.branch || undefined,
    status: sp.status || undefined,
    priority: sp.priority || undefined,
    due: sp.due || undefined,
    includeClosed: sp.closed === "1" || view === "calendar",
  });
  if (!result) return <NoAccess />;
  remindDueTasksSoon(session.tenantId);

  const t = await getTranslations("tasks");
  const locale = await getLocale();
  const lc = locale === "ar" ? "ar-EG" : "en-GB";
  // Filter choices: only the people this manager's scope covers, and their places.
  const scope = result.scope;
  const employees = await db.employee.findMany({
    where: { companyId: session.tenantId, deletedAt: null, ...(teamEmployeeWhere(scope) ?? { id: "none" }) },
    select: { id: true, fullName: true, arabicName: true, divisionId: true, branchId: true, departmentId: true },
    orderBy: { fullName: "asc" },
    take: 5000,
  });
  const ids = (key: "divisionId" | "branchId" | "departmentId") => [...new Set(employees.map((e) => e[key]).filter((id): id is string => Boolean(id)))];
  const [divisions, branches, departments] = await Promise.all([
    db.division.findMany({ where: { companyId: session.tenantId, ...(scope.tenant ? {} : { id: { in: [...new Set([...ids("divisionId"), ...scope.divisionIds])] } }) }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.branch.findMany({ where: { companyId: session.tenantId, deletedAt: null, ...(scope.tenant ? {} : { id: { in: ids("branchId") } }) }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.department.findMany({ where: { companyId: session.tenantId, ...(scope.tenant ? {} : { id: { in: ids("departmentId") } }) }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const projects = (await listProjects(actor))?.projects ?? [];
  const hrefFor = (changes: Partial<Search>) => { const q = new URLSearchParams(Object.entries({ ...sp, ...changes }).filter((e): e is [string, string] => Boolean(e[1]))); return `/tasks${q.size ? `?${q}` : ""}`; };
  const s = result.summary;
  const select = "h-9 rounded-md border border-input bg-background px-2 text-sm";

  return (
    <div className="space-y-5">
      <PageHeader title={t("title")} description={t("subtitle")} icon={ListChecks}>
        <Link href="/tasks/projects" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-semibold hover:bg-muted">
          <FolderKanban className="h-4 w-4" />{t("projectsLink")}
        </Link>
        <Link href="/tasks/checklists" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-semibold hover:bg-muted">
          <CheckCheck className="h-4 w-4" />{t("checklistsLink")}
        </Link>
        <Link href="/tasks/recurring" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-semibold hover:bg-muted">
          <Repeat className="h-4 w-4" />{t("recurringLink")}
        </Link>
        <Link href="/tasks/reports" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-semibold hover:bg-muted">
          <BarChart3 className="h-4 w-4" />{t("reportsLink")}
        </Link>
        {result.canManage && (
          <Link href="/tasks/new" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
            <Plus className="h-4 w-4" />{t("newTask")}
          </Link>
        )}
      </PageHeader>

      <StatGrid columns={4}>
        <StatCard label={t("sumOpen")} value={s.open} icon={Timer} />
        <StatCard label={t("sumAwaitingReview")} value={s.awaitingReview} icon={ClipboardCheck} tone="warning" href="/tasks?status=SUBMITTED" />
        <StatCard label={t("sumOverdue")} value={s.overdue} icon={AlarmClock} tone="danger" href="/tasks?due=overdue" />
        <StatCard label={t("sumCompleted")} value={s.completed} icon={CheckCircle2} tone="success" href="/tasks?status=COMPLETED" />
      </StatGrid>
      {(s.changesRequested > 0 || s.notCompleted > 0) && (
        <p className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {s.changesRequested > 0 && <span className="inline-flex items-center gap-1.5"><RotateCcw className="h-3.5 w-3.5" />{t("sumChangesRequested", { count: s.changesRequested })}</span>}
          {s.notCompleted > 0 && <Link href="/tasks?status=NOT_COMPLETED" className="inline-flex items-center gap-1.5 hover:underline"><XCircle className="h-3.5 w-3.5" />{t("sumNotCompleted", { count: s.notCompleted })}</Link>}
        </p>
      )}

      <form className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card p-3" method="get">
        {view !== "list" && <input type="hidden" name="view" value={view} />}
        {projects.length > 0 && (
          <select name="project" defaultValue={sp.project ?? ""} className={select} aria-label={t("project")}>
            <option value="">{t("allProjects")}</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <select name="employee" defaultValue={sp.employee ?? ""} className={select} aria-label={t("filterEmployee")}>
          <option value="">{t("filterEmployee")}</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{(locale === "ar" && e.arabicName) || e.fullName}</option>)}
        </select>
        {divisions.length > 0 && (
          <select name="division" defaultValue={sp.division ?? ""} className={select} aria-label={t("filterDivision")}>
            <option value="">{t("filterDivision")}</option>
            {divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        <select name="branch" defaultValue={sp.branch ?? ""} className={select} aria-label={t("filterBranch")}>
          <option value="">{t("filterBranch")}</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select name="department" defaultValue={sp.department ?? ""} className={select} aria-label={t("filterDepartment")}>
          <option value="">{t("filterDepartment")}</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select name="status" defaultValue={sp.status ?? ""} className={select} aria-label={t("filterStatus")}>
          <option value="">{t("filterStatusOpen")}</option>
          {TASK_STATUSES.map((status) => <option key={status} value={status}>{t(`status_${status}` as never)}</option>)}
        </select>
        <select name="priority" defaultValue={sp.priority ?? ""} className={select} aria-label={t("filterPriority")}>
          <option value="">{t("filterPriority")}</option>
          {TASK_PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority_${p}` as never)}</option>)}
        </select>
        <select name="due" defaultValue={sp.due ?? ""} className={select} aria-label={t("filterDue")}>
          <option value="">{t("filterDue")}</option>
          {["overdue", "today", "week", "none"].map((d) => <option key={d} value={d}>{t(`due_${d}` as never)}</option>)}
        </select>
        <label className="flex h-9 items-center gap-1.5 text-sm text-muted-foreground">
          <input type="checkbox" name="closed" value="1" defaultChecked={sp.closed === "1"} />{t("includeClosed")}
        </label>
        <button type="submit" className="h-9 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted">{t("apply")}</button>
        <Link href="/tasks" className="h-9 px-2 text-sm leading-9 text-muted-foreground hover:text-foreground">{t("clear")}</Link>
      </form>

      <nav className="flex gap-1.5" aria-label={t("viewAs")}>
        {(["list", "board", "calendar"] as const).map((v) => <Link key={v} href={hrefFor({ view: v === "list" ? undefined : v })} className="ba-pill" data-active={view === v}>{t(`view_${v}`)}</Link>)}
      </nav>
      {view === "board" && <TaskBoard tasks={result.tasks} timeZone={result.timeZone} />}
      {view === "calendar" && <TaskCalendar tasks={result.tasks} timeZone={result.timeZone} month={month} today={today} hrefFor={(m) => hrefFor({ month: m })} />}
      {view === "list" && <Card>
        <CardContent className="p-0">
          {result.tasks.length === 0 ? (
            <div className="p-6"><EmptyState title={t("emptyTeam")} icon={ListChecks} /></div>
          ) : (
            <ul className="divide-y divide-border/60">
              {result.tasks.map((task) => (
                <li key={task.id}>
                  <Link href={`/tasks/${task.id}`} className="flex flex-col gap-1.5 p-3 hover:bg-muted/40 sm:flex-row sm:items-center sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-foreground">{task.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {(locale === "ar" && task.assignee.arabicName) || task.assignee.fullName}
                        {task.project ? ` · ${task.project.name}` : ""}
                        {task.assignee.division ? ` · ${task.assignee.division.name}` : ""}
                        {task.assignee.branch ? ` · ${task.assignee.branch.name}` : ""}
                        {task.assignee.department ? ` · ${task.assignee.department.name}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <TaskPriorityBadge priority={task.priority} />
                      <TaskStatusBadge status={task.status} />
                      {task.overdue && <OverdueBadge />}
                      {task.status === "SUBMITTED" && task.lastOutcome && <OutcomeBadge outcome={task.lastOutcome} />}
                      {task.checklistTotal > 0 && <span className="text-xs tabular-nums text-muted-foreground">☑ {task.checklistDone}/{task.checklistTotal}</span>}
                    </div>
                    <p className={`shrink-0 text-xs tabular-nums ${task.overdue ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
                      {task.dueAt ? formatDateTime(task.dueAt, lc, result.timeZone) : t("noDue")}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>}
    </div>
  );
}

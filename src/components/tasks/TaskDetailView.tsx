/** One task: details, checklist, what the viewer can do now, and its full history. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight, Building2, CalendarClock, Camera, FileText, Paperclip, User as UserIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/utils";
import type { getTask } from "@/lib/tasks/service";
import { OutcomeBadge, OverdueBadge, TaskPriorityBadge, TaskStatusBadge } from "./TaskBadges";
import { TaskActionPanel } from "./TaskActionPanel";
import { TaskChecklist } from "./TaskChecklist";

type Detail = NonNullable<Awaited<ReturnType<typeof getTask>>>;
type FileRow = { attachment: { id: string; fileName: string; mimeType: string } };

/** Photos as thumbnails, other files as links. */
function Files({ files }: { files: FileRow[] }) {
  if (files.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {files.map(({ attachment }) =>
        attachment.mimeType.startsWith("image/") ? (
          <a key={attachment.id} href={`/api/attachments/${attachment.id}`} target="_blank" rel="noopener noreferrer" className="block h-20 w-20 overflow-hidden rounded-lg border border-border">
            <img src={`/api/attachments/${attachment.id}`} alt={attachment.fileName} className="h-full w-full object-cover" loading="lazy" />
          </a>
        ) : (
          <a key={attachment.id} href={`/api/attachments/${attachment.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-medium text-primary hover:underline">
            <Paperclip className="h-3.5 w-3.5" />{attachment.fileName}
          </a>
        ),
      )}
    </div>
  );
}

export async function TaskDetailView({ detail, timeZone, backHref, edit }: { detail: Detail; timeZone: string; backHref: string; edit?: React.ReactNode }) {
  const t = await getTranslations("tasks");
  const locale = await getLocale();
  const lc = locale === "ar" ? "ar-EG" : "en-GB";
  const { task, relation, actions, names, canChecklist } = detail;
  const person = (task.assignee.arabicName && locale === "ar" ? task.assignee.arabicName : null) || task.assignee.fullName;
  const place = [task.assignee.division?.name, task.assignee.branch?.name, task.assignee.department?.name].filter(Boolean).join(" · ");
  const checklistOpen = task.checklist.filter((item) => !item.done).length;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <Link href={backHref} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowRight className="h-4 w-4 ltr:rotate-180" />{t("back")}
        </Link>
        <a href={`/print/task/${task.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          <FileText className="h-4 w-4" />{t("taskPdf")}
        </a>
      </div>

      <Card>
        <CardHeader className="space-y-2 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <TaskStatusBadge status={task.status} />
            <TaskPriorityBadge priority={task.priority} />
            {task.overdue && <OverdueBadge />}
            {task.requiresPhoto && <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground"><Camera className="h-3 w-3" />{t("photoRequired")}</span>}
          </div>
          <CardTitle className="text-lg font-bold leading-snug text-foreground">{task.title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <UserIcon className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div>
                <dt className="text-xs text-muted-foreground">{t("assignee")}</dt>
                <dd className="font-medium text-foreground">{person} <span className="text-xs text-muted-foreground">#{task.assignee.employeeCode}</span></dd>
                <dd className="flex items-center gap-1 text-xs text-muted-foreground"><Building2 className="h-3 w-3" />{place || "—"}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <CalendarClock className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div>
                <dt className="text-xs text-muted-foreground">{t("due")}</dt>
                <dd className={`font-medium ${task.overdue ? "text-destructive" : "text-foreground"}`}>{task.dueAt ? formatDateTime(task.dueAt, lc, timeZone) : t("noDue")}</dd>
                <dd className="text-xs text-muted-foreground">{t("assignedBy", { name: names[task.createdByUserId] ?? "—" })}</dd>
              </div>
            </div>
          </dl>
          {task.project && <p className="text-sm"><span className="text-muted-foreground">{t("project")}: </span><span className="font-semibold text-foreground">{task.project.name}</span></p>}
          {task.dependsOn && <p className={`text-sm font-semibold ${["COMPLETED", "NOT_COMPLETED", "CANCELLED"].includes(task.dependsOn.status) ? "text-emerald-700" : "text-amber-800"}`}>{t(["COMPLETED", "NOT_COMPLETED", "CANCELLED"].includes(task.dependsOn.status) ? "dependencyDone" : "waitingFor", { title: task.dependsOn.title })}</p>}
          {task.description && <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{task.description}</p>}
          <Files files={task.files} />
        </CardContent>
      </Card>

      {task.checklist.length > 0 && (
        <Card><CardContent className="pt-4"><TaskChecklist taskId={task.id} items={task.checklist.map(({ id, label, done }) => ({ id, label, done }))} editable={canChecklist} /></CardContent></Card>
      )}

      {(actions.length > 0 || relation.assignee || relation.reviewer) && (
        <Card>
          <CardContent className="pt-4">
            {actions.length === 0 && <p className="mb-3 text-sm text-muted-foreground">{relation.assignee && task.status === "SUBMITTED" ? t("waitingReview") : t("nothingToDo")}</p>}
            <TaskActionPanel
              taskId={task.id}
              actions={actions}
              canComment={(relation.assignee || relation.reviewer) && !["COMPLETED", "NOT_COMPLETED", "CANCELLED"].includes(task.status)}
              requiresPhoto={task.requiresPhoto}
              checklistOpen={checklistOpen}
              lastOutcome={task.lastOutcome}
            />
          </CardContent>
        </Card>
      )}

      {edit && <Card><details><summary className="cursor-pointer px-5 py-4 text-sm font-semibold text-foreground">{t("editTask")}</summary><CardContent className="border-t border-border pt-4">{edit}</CardContent></details></Card>}

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t("history")}</CardTitle></CardHeader>
        <CardContent>
          <ol className="relative space-y-4 border-s border-border ps-5">
            {task.events.map((event) => (
              <li key={event.id} className="relative">
                <span className="absolute -start-[1.65rem] top-1.5 h-2.5 w-2.5 rounded-full bg-primary/70" />
                <p className="flex flex-wrap items-center gap-1.5 text-sm text-foreground">
                  <span className="font-semibold">{event.actorUserId ? names[event.actorUserId] ?? t("someone") : t("system")}</span>
                  <span>{t(`event_${event.type}` as never)}</span>
                  {event.outcome && <OutcomeBadge outcome={event.outcome} />}
                </p>
                {event.comment && <p className="mt-1 whitespace-pre-wrap rounded-lg bg-muted/60 p-2 text-sm text-foreground">{event.comment}</p>}
                <Files files={event.files} />
                <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(event.createdAt, lc, timeZone)}</p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}

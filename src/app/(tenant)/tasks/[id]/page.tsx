/** /tasks/[id] — a task as seen by a manager (or the assignee, if they open it here). */
import { getSession } from "@/lib/auth/session";
import { getLocale } from "next-intl/server";
import { EditTaskForm } from "@/components/tasks/EditTaskForm";
import { listProjects } from "@/lib/tasks/projects";
import { tenantYmd } from "@/lib/time/tenant-time";
import { assignableEmployees, getTask } from "@/lib/tasks/service";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { TaskDetailView } from "@/components/tasks/TaskDetailView";

export const dynamic = "force-dynamic";

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const actor = { companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email };
  const detail = await getTask(actor, (await params).id);
  if (!detail) return <NoAccess />;
  const back = detail.relation.assignee && !detail.relation.reviewer ? "/my-tasks" : "/tasks";
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const { task } = detail;
  const canEdit = detail.relation.reviewer && !["COMPLETED", "NOT_COMPLETED", "CANCELLED"].includes(task.status);
  const [people, projects, locale] = canEdit ? await Promise.all([assignableEmployees(actor), listProjects(actor, { open: true }), getLocale()]) : [[], null, "ar"];
  const nameOf = (e: { fullName: string; arabicName: string | null }) => (locale === "ar" && e.arabicName) || e.fullName;
  const options = people.map((e) => ({ id: e.id, name: nameOf(e) }));
  if (!options.some((o) => o.id === task.assignee.id)) options.unshift({ id: task.assignee.id, name: nameOf(task.assignee) });
  const projectOptions = projects?.projects.map(({ id, name }) => ({ id, name })) ?? [];
  if (task.project && !projectOptions.some((p) => p.id === task.project!.id)) projectOptions.unshift(task.project);
  const edit = canEdit ? (
    <EditTaskForm
      key={task.updatedAt.toISOString()}
      task={{ id: task.id, title: task.title, description: task.description ?? "", priority: task.priority, dueDate: task.dueAt ? tenantYmd(task.dueAt, timeZone) : "", dueTime: task.dueAt ? task.dueAt.toLocaleTimeString("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }) : "17:00", projectId: task.projectId ?? "", assigneeId: task.assigneeEmployeeId }}
      employees={options}
      projects={projectOptions}
    />
  ) : undefined;
  return <TaskDetailView detail={detail} timeZone={timeZone} backHref={back} edit={edit} />;
}

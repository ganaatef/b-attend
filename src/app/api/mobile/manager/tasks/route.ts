/**
 * B-Attend Staff (managers): the team's tasks.
 * GET ?view=review|open|overdue|done[&projectId=][&employeeId=] — review: reports waiting for a decision (default).
 * POST — give a task to one or more people, or set it to repeat. JSON, or a
 *   form with the JSON under "payload" and photos/PDFs under "documents".
 */
import { NextResponse, type NextRequest } from "next/server";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { companyInstant, mobileTaskActor, readTaskBody, taskFailure, unauthorized } from "@/lib/tasks/mobile";
import { createRecurrence, createTemplate } from "@/lib/tasks/recurrence";
import { createTasks, listTeamTasks } from "@/lib/tasks/service";
import { remindDueTasksSoon } from "@/lib/tasks/reminders-trigger";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = { companyId: context.user.companyId, userId: context.user.id, role: context.user.role, email: context.user.email };
  const view = request.nextUrl.searchParams.get("view") ?? "review";
  const projectId = request.nextUrl.searchParams.get("projectId") || undefined;
  const employeeId = request.nextUrl.searchParams.get("employeeId") || undefined;
  const result = await listTeamTasks(actor, { projectId, employeeId, ...(view === "review" ? { status: "SUBMITTED" } : view === "overdue" ? { due: "overdue" } : view === "done" ? { status: "COMPLETED", includeClosed: true } : view === "all" ? { includeClosed: true } : {}) });
  if (!result) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  remindDueTasksSoon(actor.companyId);
  return NextResponse.json({
    summary: result.summary,
    tasks: result.tasks
      .filter((task) => task.assigneeUserId !== actor.userId)
      .map((task) => ({
        id: task.id,
        title: task.title,
        status: task.status,
        priority: task.priority,
        dueAt: task.dueAt,
        project: task.project?.name ?? null,
        waitingFor: task.dependsOn && !["COMPLETED", "NOT_COMPLETED", "CANCELLED"].includes(task.dependsOn.status) ? task.dependsOn.title : null,
        overdue: task.overdue,
        lastOutcome: task.lastOutcome,
        checklistDone: task.checklistDone,
        checklistTotal: task.checklistTotal,
        assignee: { name: task.assignee.arabicName || task.assignee.fullName, code: task.assignee.employeeCode, place: [task.assignee.division?.name, task.assignee.branch?.name, task.assignee.department?.name].filter(Boolean).join(" · ") },
      })),
  });
}

export async function POST(request: NextRequest) {
  const actor = await mobileTaskActor(request);
  if (!actor) return unauthorized();
  const input = await readTaskBody(request);
  if (!input) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const { body, files } = input;
  const content = { title: body.title, description: body.description, priority: body.priority, checklist: body.checklist, requiresPhoto: body.requiresPhoto === true };
  if (body.repeat) {
    const repeat = body.repeat as Record<string, unknown>;
    const result = await createRecurrence(actor, { ...content, assigneeEmployeeIds: body.assigneeEmployeeIds, frequency: repeat.frequency, weekdays: repeat.weekdays, monthDay: repeat.monthDay, dueTime: body.dueTime, startYmd: body.dueYmd, endYmd: repeat.endYmd });
    if (!result.ok) return taskFailure(result.error);
  } else {
    const result = await createTasks(actor, { ...content, dueAt: await companyInstant(actor.companyId, body.dueYmd, body.dueTime), assigneeEmployeeIds: body.assigneeEmployeeIds, projectId: body.projectId, dependsOnId: body.dependsOnId, files });
    if (!result.ok) return taskFailure(result.error);
  }
  // The task is given; a template name already in use must not look like a failure.
  let templateSaved: boolean | undefined;
  if (typeof body.templateName === "string" && body.templateName.trim()) templateSaved = (await createTemplate(actor, { ...content, name: body.templateName })).ok;
  return NextResponse.json({ ok: true, templateSaved });
}

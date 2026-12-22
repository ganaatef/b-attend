/**
 * B-Attend Staff (managers): the team's tasks.
 * GET ?view=review|open|overdue|done — review: reports waiting for a decision (default).
 */
import { NextResponse, type NextRequest } from "next/server";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { listTeamTasks } from "@/lib/tasks/service";
import { remindDueTasksSoon } from "@/lib/tasks/reminders-trigger";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = { companyId: context.user.companyId, userId: context.user.id, role: context.user.role, email: context.user.email };
  const view = request.nextUrl.searchParams.get("view") ?? "review";
  const result = await listTeamTasks(actor, view === "review" ? { status: "SUBMITTED" } : view === "overdue" ? { due: "overdue" } : view === "done" ? { status: "COMPLETED", includeClosed: true } : {});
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
        overdue: task.overdue,
        lastOutcome: task.lastOutcome,
        checklistDone: task.checklistDone,
        checklistTotal: task.checklistTotal,
        assignee: { name: task.assignee.arabicName || task.assignee.fullName, code: task.assignee.employeeCode, place: [task.assignee.division?.name, task.assignee.branch?.name, task.assignee.department?.name].filter(Boolean).join(" · ") },
      })),
  });
}

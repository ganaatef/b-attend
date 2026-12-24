/** GET /api/mobile/tasks — the signed-in employee's tasks (open, then recently closed). */
import { NextResponse, type NextRequest } from "next/server";
import { requireMobileStaff } from "@/lib/auth/mobile";
import { listMyTasks } from "@/lib/tasks/service";
import { generateRecurringTasks } from "@/lib/tasks/recurrence";
import { remindDueTasksSoon } from "@/lib/tasks/reminders-trigger";

export async function GET(request: NextRequest) {
  const context = await requireMobileStaff(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = { companyId: context.user.companyId, userId: context.user.id, role: context.user.role, email: context.user.email };
  // The day's checklists are ready the first time the app opens that day.
  await generateRecurringTasks({ companyId: actor.companyId, checklistsOf: context.employee?.id ?? "none" });
  const { open, closed, checklists } = await listMyTasks(actor);
  remindDueTasksSoon(actor.companyId);
  const shape = (task: (typeof open)[number]) => ({ id: task.id, title: task.title, priority: task.priority, status: task.status, dueAt: task.dueAt, overdue: task.overdue, updatedAt: task.updatedAt, checklistDone: task.checklistDone, checklistTotal: task.checklistTotal });
  return NextResponse.json({ open: open.map(shape), closed: closed.map(shape), checklists: checklists.map((task) => ({ id: task.id, title: task.title, status: task.status, dueAt: task.dueAt, overdue: task.overdue, items: task.checklist })) });
}

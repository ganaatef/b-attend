/**
 * B-Attend Staff (managers): what the signed-in employee can manage.
 * GET — { isManager, can: { overtime, leave, advances, swaps, employees, tasks }, pending, tasksToReview }.
 * Employees with no team scope get isManager false and the app hides the screens.
 */
import { NextResponse, type NextRequest } from "next/server";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { hasTeam, managerActor, managerInbox, managerScopes } from "@/lib/mobile/manager";
import { hasTeamScope, loadTaskScopes, teamTaskWhere } from "@/lib/tasks/access";
import { db } from "@/lib/db";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const scopes = await managerScopes(actor);
  const can = {
    overtime: hasTeam(scopes.overtime),
    leave: hasTeam(scopes.leave),
    advances: hasTeam(scopes.advances),
    swaps: hasTeam(scopes.swaps),
    employees: hasTeam(scopes.employees),
    tasks: false,
  };
  // Tasks: anyone who may assign/review tasks (branch, department or directorate managers, HR, owner).
  const taskScopes = await loadTaskScopes(actor);
  can.tasks = hasTeamScope(taskScopes.manage);
  const taskWhere = can.tasks ? teamTaskWhere(taskScopes.manage) : null;
  const tasksToReview = taskWhere ? await db.task.count({ where: { AND: [{ companyId: actor.companyId }, taskWhere, { status: "SUBMITTED" }, { assigneeUserId: { not: actor.userId } }] } }) : 0;
  const isManager = Object.values(can).some(Boolean);
  const pending = isManager ? (await managerInbox(actor, scopes)).length : 0;
  return NextResponse.json({ isManager, can, pending, tasksToReview });
}

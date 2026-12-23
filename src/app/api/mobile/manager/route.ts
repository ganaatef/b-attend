/**
 * B-Attend Staff (managers): what the signed-in employee can manage.
 * GET — { isManager, can: { overtime, leave, advances, swaps, employees, tasks }, pending, tasksToReview }.
 * Employees with no team scope get isManager false and the app hides the screens.
 */
import { NextResponse, type NextRequest } from "next/server";
import { requireMobileStaff } from "@/lib/auth/mobile";
import { managerActor, managerAreas, managerInbox } from "@/lib/mobile/manager";
import { teamTaskWhere } from "@/lib/tasks/access";
import { db } from "@/lib/db";

export async function GET(request: NextRequest) {
  const context = await requireMobileStaff(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { can, scopes, taskScopes } = await managerAreas(actor);
  const taskWhere = can.tasks ? teamTaskWhere(taskScopes.manage) : null;
  const tasksToReview = taskWhere ? await db.task.count({ where: { AND: [{ companyId: actor.companyId }, taskWhere, { status: "SUBMITTED" }, { assigneeUserId: { not: actor.userId } }] } }) : 0;
  const isManager = Object.values(can).some(Boolean);
  const pending = isManager ? (await managerInbox(actor, scopes)).length : 0;
  return NextResponse.json({ isManager, can, pending, tasksToReview });
}

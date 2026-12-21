/**
 * B-Attend Staff (managers): what the signed-in employee can manage.
 * GET — { isManager, can: { overtime, leave, advances, swaps, employees }, pending }.
 * Employees with no team scope get isManager false and the app hides the screens.
 */
import { NextResponse, type NextRequest } from "next/server";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { hasTeam, managerActor, managerInbox, managerScopes } from "@/lib/mobile/manager";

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
  };
  const isManager = Object.values(can).some(Boolean);
  const pending = isManager ? (await managerInbox(actor, scopes)).length : 0;
  return NextResponse.json({ isManager, can, pending });
}

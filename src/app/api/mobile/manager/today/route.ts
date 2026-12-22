/**
 * B-Attend Staff (managers): my team today.
 * GET  — counts, absence alerts, each person's state, and the branches a punch can be recorded at.
 * POST — record an employee's punch: { employeeId, branchId, type, time?: "HH:mm" (today), reason? }.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { managerActor } from "@/lib/mobile/manager";
import { teamToday } from "@/lib/mobile/team-today";
import { recordManagerPunch } from "@/lib/attendance/manager-punch";
import { db } from "@/lib/db";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { hasTeamAccess } from "@/lib/auth/employee-directory-scope";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const today = await teamToday(actor);
  if (!today) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const approve = await getPermissionAccessScopes({ companyId: actor.companyId, userId: actor.userId, legacyRole: actor.role, permission: "attendance.approve" });
  const canRecord = hasTeamAccess(approve);
  const branches = canRecord ? await db.branch.findMany({ where: { companyId: actor.companyId, deletedAt: null, status: "ACTIVE" }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [];
  return NextResponse.json({ ...today, canRecord, branches });
}

const Body = z.object({
  employeeId: z.string().min(1),
  branchId: z.string().min(1),
  type: z.enum(["CLOCK_IN", "CLOCK_OUT"]),
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).optional(),
  reason: z.string().trim().max(500).optional(),
}).strict();

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const result = await recordManagerPunch(actor, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.errorCode }, { status: result.errorCode === "FORBIDDEN" || result.errorCode === "SELF" ? 403 : result.errorCode === "NOT_FOUND" ? 404 : 422 });
  return NextResponse.json({ ok: true });
}

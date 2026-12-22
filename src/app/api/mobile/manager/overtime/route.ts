/** B-Attend Staff (managers): the team's recorded overtime. GET ?month=YYYY-MM */
import { NextResponse, type NextRequest } from "next/server";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { managerActor } from "@/lib/mobile/manager";
import { overtimeLog } from "@/lib/attendance/overtime-log";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  const actor = context && (await managerActor(context));
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const log = await overtimeLog(actor, request.nextUrl.searchParams.get("month"));
  return log ? NextResponse.json(log) : NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
}

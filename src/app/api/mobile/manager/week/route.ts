/**
 * B-Attend Staff (managers): my team's shifts for a week.
 * GET ?start=YYYY-MM-DD
 * POST { action: "set", employeeId, date, policyId | null } or { action: "copy", start } (repeat last week).
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { managerActor } from "@/lib/mobile/manager";
import { copyPreviousWeek, setTeamShift, teamWeek } from "@/lib/schedules/team-week";

const Ymd = z.string().date();
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set"), employeeId: z.string().min(1), date: Ymd, policyId: z.string().min(1).nullable() }),
  z.object({ action: z.literal("copy"), start: Ymd }),
]);

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const start = Ymd.safeParse(request.nextUrl.searchParams.get("start"));
  if (!start.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const week = await teamWeek(actor, start.data);
  return week ? NextResponse.json(week) : NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
}

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  if (parsed.data.action === "copy") {
    const copied = await copyPreviousWeek(actor, parsed.data.start);
    return copied ? NextResponse.json({ ok: true, ...copied }) : NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }
  const result = await setTeamShift(actor, { employeeId: parsed.data.employeeId, ymd: parsed.data.date, policyId: parsed.data.policyId });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: ["OUT_OF_SCOPE", "OWN_SCHEDULE"].includes(result.error) ? 403 : result.error === "NOT_FOUND" ? 404 : 422 });
  return NextResponse.json({ ok: true });
}

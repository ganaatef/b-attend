/**
 * TeamLano (managers): requests waiting for me.
 * GET ?view=history — decisions of the last 60 days on my team's requests.
 * GET  — overtime, clock fixes, missions, leave, salary advances and shift swaps in my scope (never my own).
 * POST — decide one: { kind, id, decision: "APPROVE" | "REJECT", notes?, minutes? }.
 *        A rejection needs a reason; minutes (overtime) can only be lowered.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileStaff } from "@/lib/auth/mobile";
import { managerActor, managerDecide, managerHistory, managerInboxPage, managerScopes } from "@/lib/mobile/manager";

const Body = z.object({
  kind: z.enum(["OVERTIME", "LEAVE", "ADVANCE", "SWAP", "CLOCK_FIX", "MISSION", "DEVICE"]),
  id: z.string().min(1),
  decision: z.enum(["APPROVE", "REJECT"]),
  notes: z.string().trim().max(500).nullish(),
  minutes: z.number().int().min(1).max(1440).nullish(),
  workedConfirmed: z.boolean().optional(),
}).strict();

export async function GET(request: NextRequest) {
  const context = await requireMobileStaff(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const scopes = await managerScopes(actor);
  if (request.nextUrl.searchParams.get("view") === "history") return NextResponse.json({ items: await managerHistory(actor, scopes) });
  return NextResponse.json(await managerInboxPage(actor, scopes));
}

export async function POST(request: NextRequest) {
  const context = await requireMobileStaff(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const result = await managerDecide(actor, { ...parsed.data, approve: parsed.data.decision === "APPROVE" });
  if (!result.ok) {
    const status = result.error === "NOT_FOUND" ? 404 : ["NOT_PENDING", "PAYROLL_BUSY", "PERIOD_CLOSED", "ADVANCE_MONTH_CLOSED"].includes(result.error) ? 409 : ["OUT_OF_SCOPE", "OWN_REQUEST", "OWN_SWAP", "WAITING_FOR_HR"].includes(result.error) ? 403 : 422;
    return NextResponse.json({ error: result.error }, { status });
  }
  return NextResponse.json({ ok: true });
}

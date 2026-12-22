/** B-Attend Staff (managers): repeating tasks. GET — the list. POST { id, active } — pause or resume. */
import { NextResponse, type NextRequest } from "next/server";
import { hasTeamScope, loadTaskScopes } from "@/lib/tasks/access";
import { listRecurrences, setRecurrenceActive } from "@/lib/tasks/recurrence";
import { mobileTaskActor, readTaskBody, taskFailure, unauthorized } from "@/lib/tasks/mobile";

export async function GET(request: NextRequest) {
  const actor = await mobileTaskActor(request);
  if (!actor) return unauthorized();
  if (!hasTeamScope((await loadTaskScopes(actor)).manage)) return taskFailure("FORBIDDEN");
  const rows = await listRecurrences(actor);
  return NextResponse.json({ items: rows.map((r) => ({ id: r.id, title: r.title, frequency: r.frequency, weekdays: r.weekdays?.split(",") ?? [], monthDay: r.monthDay, dueTime: r.dueTime, endYmd: r.endYmd, active: r.active, people: r.people.map((p) => p.arabicName || p.fullName) })) });
}

export async function POST(request: NextRequest) {
  const actor = await mobileTaskActor(request);
  if (!actor) return unauthorized();
  const input = await readTaskBody(request);
  if (!input || typeof input.body.id !== "string" || typeof input.body.active !== "boolean") return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  if (!hasTeamScope((await loadTaskScopes(actor)).manage)) return taskFailure("FORBIDDEN");
  const result = await setRecurrenceActive(actor, input.body.id, input.body.active);
  return result.ok ? NextResponse.json({ ok: true }) : taskFailure(result.error);
}

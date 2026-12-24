/**
 * TeamLano (managers): work checklists of the people they manage.
 * GET [?employeeId=] — with today's progress. POST { title, items, assigneeEmployeeIds, weekdays, dueTime } — one for each person.
 */
import { NextResponse, type NextRequest } from "next/server";
import { closePastChecklists, createChecklist, listChecklists } from "@/lib/tasks/checklists";
import { generateRecurringTasks } from "@/lib/tasks/recurrence";
import { remindDueTasksSoon } from "@/lib/tasks/reminders-trigger";
import { mobileTaskActor, readTaskBody, taskFailure, unauthorized } from "@/lib/tasks/mobile";

export async function GET(request: NextRequest) {
  const actor = await mobileTaskActor(request);
  if (!actor) return unauthorized();
  await closePastChecklists({ companyId: actor.companyId });
  // A small team's lists are ready at once; a big company's follow after the response.
  await generateRecurringTasks({ companyId: actor.companyId, limit: 40 });
  remindDueTasksSoon(actor.companyId);
  const items = await listChecklists(actor, { employeeId: request.nextUrl.searchParams.get("employeeId") || undefined });
  return items ? NextResponse.json({ items }) : taskFailure("FORBIDDEN");
}

export async function POST(request: NextRequest) {
  const actor = await mobileTaskActor(request);
  if (!actor) return unauthorized();
  const input = await readTaskBody(request);
  if (!input) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const { title, items, assigneeEmployeeIds, weekdays, dueTime } = input.body;
  const result = await createChecklist(actor, { title, items, assigneeEmployeeIds, weekdays, dueTime });
  return result.ok ? NextResponse.json({ ok: true, id: result.id }) : taskFailure(result.error);
}

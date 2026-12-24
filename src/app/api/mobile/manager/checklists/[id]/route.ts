/** TeamLano (managers): one work checklist. GET; POST { action: "edit", … } or { action: "stop" | "resume" }. */
import { NextResponse, type NextRequest } from "next/server";
import { editChecklist, listChecklists, setChecklistActive } from "@/lib/tasks/checklists";
import { mobileTaskActor, readTaskBody, taskFailure, unauthorized } from "@/lib/tasks/mobile";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const actor = await mobileTaskActor(request);
  if (!actor) return unauthorized();
  const item = (await listChecklists(actor, { id: (await params).id }))?.[0];
  return item ? NextResponse.json({ item }) : taskFailure("NOT_FOUND");
}

export async function POST(request: NextRequest, { params }: Context) {
  const actor = await mobileTaskActor(request);
  if (!actor) return unauthorized();
  const input = await readTaskBody(request);
  const action = input?.body.action;
  if (!input || (action !== "edit" && action !== "stop" && action !== "resume")) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const id = (await params).id;
  const { title, items, weekdays, dueTime } = input.body;
  const result = action === "edit" ? await editChecklist(actor, id, { title, items, weekdays, dueTime }) : await setChecklistActive(actor, id, action === "resume");
  return result.ok ? NextResponse.json({ ok: true }) : taskFailure(result.error);
}

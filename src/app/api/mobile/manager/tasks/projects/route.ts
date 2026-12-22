/** B-Attend Staff (managers): task projects. GET — with progress. POST { name, dueOn? } or { id, closed }. */
import { NextResponse, type NextRequest } from "next/server";
import { createProject, listProjects, setProjectClosed } from "@/lib/tasks/projects";
import { mobileTaskActor, readTaskBody, taskFailure, unauthorized } from "@/lib/tasks/mobile";
import { ymdFromDayKey } from "@/lib/time/tenant-time";

export async function GET(request: NextRequest) {
  const actor = await mobileTaskActor(request);
  if (!actor) return unauthorized();
  const result = await listProjects(actor);
  if (!result) return taskFailure("FORBIDDEN");
  return NextResponse.json({ canManage: result.canManage, projects: result.projects.map((p) => ({ id: p.id, name: p.name, dueOn: p.dueOn ? ymdFromDayKey(p.dueOn) : null, closed: Boolean(p.closedAt), mine: p.mine, total: p.total, done: p.done, overdue: p.overdue })) });
}

export async function POST(request: NextRequest) {
  const actor = await mobileTaskActor(request);
  if (!actor) return unauthorized();
  const input = await readTaskBody(request);
  if (!input) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const { id, closed, name, dueOn } = input.body;
  if (typeof id === "string") {
    const result = await setProjectClosed(actor, id, closed === true);
    return result.ok ? NextResponse.json({ ok: true }) : taskFailure("FORBIDDEN");
  }
  const result = await createProject(actor, { name: typeof name === "string" ? name : "", dueOn: typeof dueOn === "string" ? dueOn : undefined });
  return result.ok ? NextResponse.json({ ok: true, id: result.id }) : taskFailure(result.error);
}

/** B-Attend Staff (managers): what the new-task form offers. People without a login are listed but cannot be picked yet. */
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { hasTeamScope, loadTaskScopes, teamEmployeeWhere } from "@/lib/tasks/access";
import { listProjects } from "@/lib/tasks/projects";
import { listTemplates } from "@/lib/tasks/recurrence";
import { listTeamTasks } from "@/lib/tasks/service";
import { mobileTaskActor, unauthorized } from "@/lib/tasks/mobile";

export async function GET(request: NextRequest) {
  const actor = await mobileTaskActor(request);
  if (!actor) return unauthorized();
  const scopes = await loadTaskScopes(actor);
  const where = teamEmployeeWhere(scopes.manage);
  if (!where || !hasTeamScope(scopes.manage)) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const [people, projects, templates, open] = await Promise.all([
    db.employee.findMany({
      where: { companyId: actor.companyId, deletedAt: null, status: "ACTIVE", ...where },
      select: { id: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, userId: true, branch: { select: { name: true } } },
      orderBy: { fullName: "asc" },
      take: 1000,
    }),
    listProjects(actor, { open: true }),
    listTemplates(actor.companyId),
    listTeamTasks(actor),
  ]);
  return NextResponse.json({
    people: people.map((p) => ({ id: p.id, name: p.arabicName || p.fullName, nameEn: p.fullName, code: p.employeeCode, jobTitle: p.jobTitle, branch: p.branch?.name ?? null, hasLogin: Boolean(p.userId), me: p.userId === actor.userId })),
    projects: (projects?.projects ?? []).map((p) => ({ id: p.id, name: p.name })),
    templates: templates.map(({ id, name, title, description, priority, checklist, requiresPhoto }) => ({ id, name, title, description, priority, checklist, requiresPhoto })),
    openTasks: (open?.tasks ?? []).slice(0, 200).map((t) => ({ id: t.id, title: t.title, assignee: t.assignee.arabicName || t.assignee.fullName })),
  });
}

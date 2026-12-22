/**
 * B-Attend Staff (managers): penalties for my team.
 * GET — the company's policy and my team's cases. GET ?employee=&item=&date= — the penalty the policy gives this time.
 * POST { employeeId, policyItemId? | title + days, details?, date } — propose one; HR decides.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { db } from "@/lib/db";
import { hasTeam, inScope, managerActor, managerScopes, scopeWhere } from "@/lib/mobile/manager";
import { createPenaltyCase, nextOccurrence } from "@/lib/hr/penalty-cases";
import { stepFor } from "@/lib/hr/penalty-policy";
import { ymdFromDayKey } from "@/lib/time/tenant-time";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const scope = (await managerScopes(actor)).overtime;
  if (!hasTeam(scope)) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const { companyId } = actor;
  const query = request.nextUrl.searchParams;
  if (query.get("item")) {
    const [item, employee] = await Promise.all([
      db.penaltyPolicyItem.findFirst({ where: { id: query.get("item")!, companyId } }),
      db.employee.findFirst({ where: { id: query.get("employee") ?? "", companyId }, select: { id: true, branchId: true, departmentId: true, divisionId: true } }),
    ]);
    const date = z.string().date().safeParse(query.get("date"));
    if (!item || !employee || !inScope(scope, employee) || !date.success) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    const occurrence = await nextOccurrence(companyId, employee.id, item.id, date.data);
    return NextResponse.json({ occurrence, days: stepFor(item.steps, occurrence) });
  }
  const [policy, cases] = await Promise.all([
    db.penaltyPolicyItem.findMany({ where: { companyId }, select: { id: true, category: true, title: true, steps: true }, orderBy: [{ sortOrder: "asc" }, { title: "asc" }] }),
    db.penaltyCase.findMany({ where: { companyId, employee: { id: { not: actor.employeeId }, ...scopeWhere(scope) } }, include: { employee: { select: { fullName: true, arabicName: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  return NextResponse.json({
    policy,
    cases: cases.map((c) => ({ id: c.id, employee: c.employee.arabicName || c.employee.fullName, title: c.title, date: ymdFromDayKey(c.occurredOn), days: c.days, occurrence: c.occurrence, status: c.status, details: c.details, statement: c.employeeStatement, decisionNotes: c.decisionNotes })),
  });
}

const Body = z.object({
  employeeId: z.string().min(1),
  policyItemId: z.string().min(1).nullish(),
  title: z.string().trim().max(160).nullish(),
  days: z.number().min(0).max(5).nullish(),
  details: z.string().trim().max(1000).nullish(),
  date: z.string().date(),
}).strict();

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const actor = await managerActor(context);
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const { date, ...rest } = parsed.data;
  const result = await createPenaltyCase(actor, { ...rest, ymd: date });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: ["OUT_OF_SCOPE", "OWN_REQUEST"].includes(result.error) ? 403 : result.error === "NOT_FOUND" ? 404 : 422 });
  return NextResponse.json({ ok: true, id: result.id, days: result.days, occurrence: result.occurrence }, { status: 201 });
}

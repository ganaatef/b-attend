/**
 * B-Attend Staff (managers): refer one of my team to an investigation.
 * GET — my team's investigations (no statements). POST { employeeId, title, details?, date }.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { db } from "@/lib/db";
import { hasTeam, managerActor, managerScopes, scopeWhere } from "@/lib/mobile/manager";
import { openInvestigation } from "@/lib/hr/investigations";
import { ymdFromDayKey } from "@/lib/time/tenant-time";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  const actor = context && (await managerActor(context));
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const scope = (await managerScopes(actor)).overtime;
  if (!hasTeam(scope)) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const rows = await db.investigation.findMany({ where: { companyId: actor.companyId, employee: { id: { not: actor.employeeId }, ...scopeWhere(scope) } }, include: { employee: { select: { fullName: true, arabicName: true } } }, orderBy: { createdAt: "desc" }, take: 100 });
  return NextResponse.json({ items: rows.map((r) => ({ id: r.id, number: r.number, title: r.title, date: ymdFromDayKey(r.occurredOn), status: r.status, outcome: r.outcome, suspendedUntil: r.suspendedUntil ? ymdFromDayKey(r.suspendedUntil) : null, employee: r.employee.arabicName || r.employee.fullName, employeeEn: r.employee.fullName })) });
}

const Body = z.object({ employeeId: z.string().min(1), title: z.string().trim().min(3).max(160), details: z.string().max(4000).optional(), date: z.string().date() }).strict();

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  const actor = context && (await managerActor(context));
  if (!actor) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const { date, ...rest } = parsed.data;
  const result = await openInvestigation(actor, { ...rest, occurredOn: date });
  return result.ok ? NextResponse.json({ ok: true, id: result.id, number: result.number }) : NextResponse.json({ error: result.error }, { status: 409 });
}

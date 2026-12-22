/**
 * B-Attend Staff: the company's penalty policy and my own cases.
 * GET — policy items, the company's signed policy file, my cases.
 * POST { id, statement } — my side of a case still waiting for a decision.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { db } from "@/lib/db";
import { submitPenaltyStatement } from "@/lib/hr/penalty-cases";
import { ymdFromDayKey } from "@/lib/time/tenant-time";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { companyId, id: employeeId } = context.employee;
  const [policy, cases, settings, holidays] = await Promise.all([
    db.penaltyPolicyItem.findMany({ where: { companyId }, select: { category: true, title: true, steps: true }, orderBy: [{ sortOrder: "asc" }, { title: "asc" }] }),
    db.penaltyCase.findMany({ where: { companyId, employeeId }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.companySettings.findUnique({ where: { companyId }, select: { penaltyPolicyFileId: true } }),
    db.publicHoliday.findMany({ where: { companyId, date: { gte: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)) } }, select: { date: true, name: true, nameAr: true, estimated: true }, orderBy: { date: "asc" }, take: 60 }),
  ]);
  const file = settings?.penaltyPolicyFileId ? await db.fileAttachment.findFirst({ where: { id: settings.penaltyPolicyFileId, companyId }, select: { id: true, mimeType: true } }) : null;
  return NextResponse.json({
    policy,
    file,
    holidays: holidays.map((h) => ({ date: ymdFromDayKey(h.date), name: h.name, nameAr: h.nameAr, estimated: h.estimated })),
    cases: cases.map((c) => ({ id: c.id, title: c.title, date: ymdFromDayKey(c.occurredOn), days: c.days, occurrence: c.occurrence, status: c.status, details: c.details, statement: c.employeeStatement, decisionNotes: c.decisionNotes })),
  });
}

const Body = z.object({ id: z.string().min(1), statement: z.string().trim().min(3).max(2000) }).strict();

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const result = await submitPenaltyStatement({ companyId: context.employee.companyId, employeeId: context.employee.id, caseId: parsed.data.id, statement: parsed.data.statement, userId: context.user.id, email: context.user.email });
  return result.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: result.error }, { status: 409 });
}

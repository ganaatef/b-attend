/** B-Attend Staff: investigations about me. GET — questions and my answers. POST { id, text } — my answer. */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { answerInvestigation, myInvestigations } from "@/lib/hr/investigations";
import { ymdFromDayKey } from "@/lib/time/tenant-time";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const rows = await myInvestigations(context.employee.companyId, context.employee.id);
  const day = (d: Date | null) => (d ? ymdFromDayKey(d) : null);
  return NextResponse.json({ items: rows.map((r) => ({ ...r, occurredOn: undefined, date: day(r.occurredOn), suspendedFrom: day(r.suspendedFrom), suspendedUntil: day(r.suspendedUntil) })) });
}

const Body = z.object({ id: z.string().min(1), text: z.string().trim().min(2).max(4000) }).strict();

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const result = await answerInvestigation({ companyId: context.employee.companyId, employeeId: context.employee.id, userId: context.user.id, email: context.user.email, ...parsed.data });
  return result.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: result.error }, { status: 409 });
}

/**
 * GET  — one team member's open issues this month (absent days, missing clock-outs, requests).
 * POST { dates, action, ... } — decide absent days (see AbsenceAction).
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileStaff } from "@/lib/auth/mobile";
import { managerActor, managerScopes } from "@/lib/mobile/manager";
import { closingDetail, parseMonth, settleAbsences, type AbsenceAction } from "@/lib/mobile/closing";

async function actorFor(request: NextRequest) {
  const context = await requireMobileStaff(request);
  if (!context) return null;
  const actor = await managerActor(context);
  return actor ? { actor, scopes: await managerScopes(actor) } : null;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ employeeId: string }> }) {
  const ctx = await actorFor(request);
  if (!ctx) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { year, month } = await parseMonth(request.nextUrl.searchParams.get("month"), ctx.actor.companyId);
  const detail = await closingDetail(ctx.actor, ctx.scopes, (await params).employeeId, year, month);
  if (!detail) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json(detail);
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("LEAVE"), leaveTypeId: z.string().min(1), dates: z.array(z.string()).min(1).max(62) }),
  z.object({ action: z.enum(["DAY_OFF", "EXCUSED", "UNEXCUSED", "UNDO_DAY_OFF"]), dates: z.array(z.string()).min(1).max(62) }),
  z.object({ action: z.literal("CLOCK_OUT"), clockOut: z.string(), reason: z.string().trim().min(3).max(300), dates: z.array(z.string()).min(1).max(1) }),
  z.object({ action: z.literal("PRESENT"), clockIn: z.string(), clockOut: z.string(), reason: z.string().trim().min(3).max(300), mission: z.boolean(), dates: z.array(z.string()).min(1).max(62) }),
]);

export async function POST(request: NextRequest, { params }: { params: Promise<{ employeeId: string }> }) {
  const ctx = await actorFor(request);
  if (!ctx) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const { action, dates, ...details } = parsed.data;
  const result = await settleAbsences(ctx.actor, ctx.scopes, (await params).employeeId, dates, { mode: action, ...details } as AbsenceAction);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 403 });
  return NextResponse.json(result);
}

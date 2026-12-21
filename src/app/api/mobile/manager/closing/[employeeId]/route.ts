/**
 * GET  — one team member's open issues this month (absent days, missing clock-outs, requests).
 * POST { dates, action: "LEAVE" | "DAY_OFF", leaveTypeId? } — settle absent days.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { managerActor, managerScopes } from "@/lib/mobile/manager";
import { closingDetail, parseMonth, settleAbsences } from "@/lib/mobile/closing";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

async function actorFor(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return null;
  const actor = await managerActor(context);
  return actor ? { actor, scopes: await managerScopes(actor) } : null;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ employeeId: string }> }) {
  const ctx = await actorFor(request);
  if (!ctx) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { year, month } = parseMonth(request.nextUrl.searchParams.get("month"), await getCompanyTimeZone(ctx.actor.companyId));
  const detail = await closingDetail(ctx.actor, ctx.scopes, (await params).employeeId, year, month);
  if (!detail) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json(detail);
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("LEAVE"), leaveTypeId: z.string().min(1), dates: z.array(z.string()).min(1).max(62) }),
  z.object({ action: z.literal("DAY_OFF"), dates: z.array(z.string()).min(1).max(62) }),
]);

export async function POST(request: NextRequest, { params }: { params: Promise<{ employeeId: string }> }) {
  const ctx = await actorFor(request);
  if (!ctx) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const how = parsed.data.action === "LEAVE" ? { action: "LEAVE" as const, leaveTypeId: parsed.data.leaveTypeId } : { action: "DAY_OFF" as const };
  const result = await settleAbsences(ctx.actor, ctx.scopes, (await params).employeeId, parsed.data.dates, how);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 403 });
  return NextResponse.json(result);
}

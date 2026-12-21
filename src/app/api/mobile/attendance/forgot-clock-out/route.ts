/**
 * Staff app: GET the day (if any) with a clock-in but no clock-out;
 * POST { date, time, reason } asks the manager to record the clock-out.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { findDayMissingClockOut, submitForgotClockOut } from "@/lib/attendance/forgot-clock-out";

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const day = await findDayMissingClockOut(context.employee.companyId, context.employee.id);
  return NextResponse.json({ day: day ? { date: day.ymd, clockIn: day.clockIn.toISOString(), pending: !!day.pendingRequestId } : null });
}

const Body = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  reason: z.string().trim().min(3).max(500),
});

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const employee = await db.employee.findFirst({
    where: { id: context.employee.id, companyId: context.employee.companyId },
    select: { id: true, userId: true, branchId: true, departmentId: true, fullName: true, arabicName: true },
  });
  if (!employee) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const result = await submitForgotClockOut({
    companyId: context.employee.companyId,
    employee,
    requestedById: context.user.id,
    actorEmail: context.user.email,
    ymd: parsed.data.date,
    hm: parsed.data.time,
    reason: parsed.data.reason,
  });
  if (!result.ok) return NextResponse.json({ error: result.code }, { status: result.code === "ALREADY_REQUESTED" ? 409 : 422 });
  return NextResponse.json({ id: result.requestId }, { status: 201 });
}

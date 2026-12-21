/**
 * B-Attend Staff: shift swaps.
 *
 * GET  — swaps I asked for (outgoing) and swaps asked of me (incoming), newest first.
 * POST — ask a colleague: { scheduleId, targetEmployeeId, targetScheduleId?, reason? }.
 *        Without targetScheduleId the colleague takes my shift; with it we exchange.
 *        The colleague accepts in the app, then a manager approves on the web.
 *
 * Errors: 401, 400 INVALID_REQUEST, 422 NOT_YOUR_SHIFT | SHIFT_STARTED |
 * SHIFT_HAS_PUNCHES | SAME_EMPLOYEE | OTHER_BRANCH | COLLEAGUE_BUSY |
 * YOU_ARE_BUSY | NOT_FOUND, 409 ALREADY_ASKED.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { createShiftSwap } from "@/lib/schedules/shift-swaps";
import { ymdFromDayKey } from "@/lib/time/tenant-time";

const CreateSchema = z.object({
  scheduleId: z.string().min(1),
  targetEmployeeId: z.string().min(1),
  targetScheduleId: z.string().min(1).nullish(),
  reason: z.string().trim().max(300).nullish(),
}).strict();

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { companyId, id: employeeId } = context.employee;
  const swaps = await db.shiftSwapRequest.findMany({
    where: { companyId, OR: [{ requesterEmployeeId: employeeId }, { targetEmployeeId: employeeId }] },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  const scheduleIds = swaps.flatMap((s) => [s.requesterScheduleId, s.targetScheduleId].filter(Boolean) as string[]);
  const employeeIds = swaps.flatMap((s) => [s.requesterEmployeeId, s.targetEmployeeId]);
  const [schedules, employees] = await Promise.all([
    db.schedule.findMany({ where: { companyId, id: { in: scheduleIds } }, select: { id: true, date: true, expectedStart: true, expectedEnd: true } }),
    db.employee.findMany({ where: { companyId, id: { in: employeeIds } }, select: { id: true, fullName: true, arabicName: true } }),
  ]);
  const shift = (id: string | null) => {
    const s = schedules.find((row) => row.id === id);
    return s ? { id: s.id, date: ymdFromDayKey(s.date), start: s.expectedStart, end: s.expectedEnd } : null;
  };
  const person = (id: string) => {
    const e = employees.find((row) => row.id === id);
    return e ? { id: e.id, name: e.fullName, arabicName: e.arabicName } : null;
  };
  const view = (s: (typeof swaps)[number]) => ({
    id: s.id,
    status: s.status,
    reason: s.reason,
    managerNotes: s.status === "REJECTED" ? s.managerNotes : null,
    requester: person(s.requesterEmployeeId),
    colleague: person(s.targetEmployeeId),
    myShift: shift(s.requesterScheduleId),
    theirShift: shift(s.targetScheduleId),
    createdAt: s.createdAt.toISOString(),
  });
  return NextResponse.json({
    outgoing: swaps.filter((s) => s.requesterEmployeeId === employeeId).map(view),
    incoming: swaps.filter((s) => s.targetEmployeeId === employeeId).map(view),
  });
}

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = CreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const result = await createShiftSwap({
    companyId: context.employee.companyId,
    requester: { employeeId: context.employee.id, branchId: context.employee.branchId, userId: context.user.id },
    scheduleId: parsed.data.scheduleId,
    targetEmployeeId: parsed.data.targetEmployeeId,
    targetScheduleId: parsed.data.targetScheduleId ?? null,
    reason: parsed.data.reason ?? null,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.error === "ALREADY_ASKED" ? 409 : 422 });
  return NextResponse.json({ ok: true, id: result.swap.id, status: result.swap.status }, { status: 201 });
}

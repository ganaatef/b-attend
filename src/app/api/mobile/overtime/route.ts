/**
 * B-Attend Staff: overtime requests.
 *
 * GET  — the company's overtime policy for the app ({ mode, minMinutes,
 *        steps }), the employee's recent overtime requests, and the days of
 *        the last 14 that have recorded overtime but no request yet
 *        (eligibleDays) — what the employee can still ask for.
 * POST — ask for overtime for one day: { date: "YYYY-MM-DD", reason }.
 *        The day must have an accepted clock-out and overtime at or above the
 *        company minimum, with no punch of that shift still under review.
 *
 * Errors: 401 UNAUTHORIZED, 400 INVALID_REQUEST, 422 OVERTIME_OFF |
 * OVERTIME_NO_DAY | OVERTIME_BELOW_MINIMUM | OVERTIME_PUNCH_UNDER_REVIEW,
 * 409 OVERTIME_DUPLICATE.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { overtimeRequestPolicy, shiftUsesRequests } from "@/lib/attendance/overtime-requests";
import { submitOvertimeRequest } from "@/lib/attendance/overtime-submit";
import { addDaysYmd, dayKeyFromYmd, tenantToday, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

const CreateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(3).max(500),
}).strict();

function stepOf(request: { status: string; approvalStep: number }) {
  if (request.status !== "PENDING") return null;
  return request.approvalStep >= 2 ? "HR" : "MANAGER";
}

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { companyId, id: employeeId } = context.employee;
  const timeZone = await getCompanyTimeZone(companyId);
  const today = tenantToday(timeZone);
  const from = dayKeyFromYmd(addDaysYmd(today.ymd, -14));
  const settings = await db.companySettings.findUnique({ where: { companyId } });
  const policy = overtimeRequestPolicy(settings);

  const [requests, days] = await Promise.all([
    db.approvalRequest.findMany({
      where: { companyId, employeeId, type: "OVERTIME" },
      orderBy: { date: "desc" },
      take: 30,
      select: { id: true, date: true, status: true, approvalStep: true, proposedMinutes: true, approvedMinutes: true, managerNotes: true, reason: true, createdAt: true },
    }),
    policy.active
      ? db.attendanceDay.findMany({
          where: { companyId, employeeId, date: { gte: from }, overtimeMinutes: { gt: 0 }, actualClockOut: { not: null } },
          orderBy: { date: "desc" },
          select: { date: true, overtimeMinutes: true, scheduledEnd: true, actualClockOut: true },
        })
      : Promise.resolve([]),
  ]);
  const asked = new Set(requests.filter((r) => r.status !== "CANCELLED" && r.date).map((r) => ymdFromDayKey(r.date!)));
  const eligibleDays = days
    .filter((day) => day.overtimeMinutes >= policy.minMinutes && shiftUsesRequests(policy, day) && !asked.has(ymdFromDayKey(day.date)))
    .map((day) => ({ date: ymdFromDayKey(day.date), minutes: day.overtimeMinutes }));

  return NextResponse.json({
    policy: { active: policy.active, mode: policy.mode, minMinutes: policy.minMinutes, steps: policy.steps },
    eligibleDays,
    requests: requests.map((r) => ({
      id: r.id,
      date: r.date ? ymdFromDayKey(r.date) : null,
      status: r.status,
      waitingFor: stepOf(r),
      proposedMinutes: r.proposedMinutes,
      approvedMinutes: r.approvedMinutes,
      reason: r.reason,
      managerNotes: r.status === "REJECTED" ? r.managerNotes : null,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = CreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const result = await submitOvertimeRequest({
    companyId: context.employee.companyId,
    actor: { userId: context.user.id, email: context.user.email },
    employee: { id: context.employee.id, branchId: context.employee.branchId },
    ymd: parsed.data.date,
    reason: parsed.data.reason,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.error === "OVERTIME_DUPLICATE" ? 409 : 422 });
  return NextResponse.json({ ok: true, requestId: result.requestId, minutes: result.minutes }, { status: 201 });
}

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { ensureDefaultLeaveTypes, ensureLeaveBalances } from "@/lib/hr/leave-balances";
import { leaveTypeArabicName } from "@/lib/hr/leave-rules";
import { createLeaveRequest } from "@/lib/hr/leave-requests";
import { tenantToday } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

type LeaveTypeRef = { id: string; name: string; code: string };

/** Adds the Arabic name of a built-in leave type (null for custom names). */
function withArabicName(type: LeaveTypeRef) {
  return { ...type, nameAr: leaveTypeArabicName(type) };
}

const CreateLeaveRequestSchema = z.object({
  leaveTypeId: z.string().min(1),
  startDate: z.string().date(),
  endDate: z.string().date(),
  reason: z.string().trim().max(500).optional(),
});

export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const companyId = context.employee.companyId;
  const currentYear = Number(tenantToday(await getCompanyTimeZone(companyId)).ymd.slice(0, 4));
  await ensureDefaultLeaveTypes(companyId);
  await ensureLeaveBalances(companyId, context.employee.id, currentYear);
  const [balances, leaveRequests, leaveTypes] = await Promise.all([
    db.leaveBalance.findMany({
      where: { employeeId: context.employee.id, year: currentYear, companyId: context.employee.companyId },
      include: { leaveType: { select: { id: true, name: true, code: true } } },
      orderBy: { leaveType: { name: "asc" } },
    }),
    db.leaveRequest.findMany({
      where: { companyId: context.employee.companyId, employeeId: context.employee.id },
      include: { leaveType: { select: { id: true, name: true, code: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    db.leaveType.findMany({
      where: { companyId: context.employee.companyId, active: true },
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return NextResponse.json({
    leaveTypes: leaveTypes.map(withArabicName),
    balances: balances.map((balance) => ({
      id: balance.id,
      leaveType: withArabicName(balance.leaveType),
      year: balance.year,
      remaining: balance.remaining,
      used: balance.used,
      pending: balance.pending,
      total: balance.openingBalance + balance.accrued,
    })),
    requests: leaveRequests.map((leave) => ({
      id: leave.id,
      leaveType: withArabicName(leave.leaveType),
      startDate: leave.startDate,
      endDate: leave.endDate,
      daysCount: leave.daysCount,
      status: leave.status,
      reason: leave.reason,
      createdAt: leave.createdAt,
    })),
  });
}

export async function POST(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const feature = await canUseHrFeature(context.employee.companyId, "hr_leave");
  if (!feature.allowed) return NextResponse.json({ error: "LEAVE_FEATURE_UNAVAILABLE" }, { status: 403 });

  const parsed = CreateLeaveRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_LEAVE_REQUEST" }, { status: 400 });
  const result = await createLeaveRequest({
    companyId: context.employee.companyId,
    employeeId: context.employee.id,
    leaveTypeId: parsed.data.leaveTypeId,
    startYmd: parsed.data.startDate,
    endYmd: parsed.data.endDate,
    reason: parsed.data.reason,
    requestedById: context.user.id,
  });
  if (!result.ok) {
    const status = result.code === "INVALID_DATE_RANGE" ? 400
      : result.code === "LEAVE_TYPE_NOT_FOUND" ? 404
      : result.code === "OVERLAPPING_LEAVE_REQUEST" ? 409
      : 422;
    return NextResponse.json({ error: result.code }, { status });
  }
  const leaveRequest = result.request;
  await db.auditLog.create({
    data: {
      companyId: context.employee.companyId,
      actorId: context.user.id,
      actorEmail: context.user.email,
      action: "LEAVE_REQUEST_CREATED",
      entityType: "LeaveRequest",
      entityId: leaveRequest.id,
      reason: `${leaveRequest.daysCount} days ${result.leaveType.name} (B-Attend Staff)`,
    },
  });

  return NextResponse.json({
    id: leaveRequest.id,
    leaveType: withArabicName(leaveRequest.leaveType),
    startDate: leaveRequest.startDate,
    endDate: leaveRequest.endDate,
    daysCount: leaveRequest.daysCount,
    status: leaveRequest.status,
    reason: leaveRequest.reason,
    createdAt: leaveRequest.createdAt,
  }, { status: 201 });
}

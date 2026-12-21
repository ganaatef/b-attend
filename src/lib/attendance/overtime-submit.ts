/**
 * Asking for overtime by hand (MANUAL mode, or any active mode when a manager
 * asks on an employee's behalf). Shared by the web form and the mobile API.
 * The caller has already checked the actor may submit for this employee.
 */

import { db } from "@/lib/db";
import { logTenantEvent } from "@/lib/auth/audit";
import { dayKeyFromYmd } from "@/lib/time/tenant-time";
import { notifyApproversOfOvertime, overtimeDedupeKey, overtimeRequestPolicy, shiftUsesRequests } from "./overtime-requests";

export type OvertimeSubmitError = "OVERTIME_OFF" | "OVERTIME_NO_DAY" | "OVERTIME_BELOW_MINIMUM" | "OVERTIME_DUPLICATE" | "OVERTIME_PUNCH_UNDER_REVIEW";

export async function submitOvertimeRequest(params: {
  companyId: string;
  actor: { userId: string; email: string };
  employee: { id: string; branchId: string | null };
  ymd: string;
  reason: string;
}): Promise<{ ok: true; requestId: string; minutes: number } | { ok: false; error: OvertimeSubmitError }> {
  const settings = await db.companySettings.findUnique({ where: { companyId: params.companyId } });
  const policy = overtimeRequestPolicy(settings);
  if (!policy.active) return { ok: false, error: "OVERTIME_OFF" };

  const dayKey = dayKeyFromYmd(params.ymd);
  const day = await db.attendanceDay.findUnique({
    where: { companyId_employeeId_date: { companyId: params.companyId, employeeId: params.employee.id, date: dayKey } },
  });
  if (!day || !day.actualClockOut || !shiftUsesRequests(policy, day)) return { ok: false, error: "OVERTIME_NO_DAY" };
  if (day.overtimeMinutes <= 0 || day.overtimeMinutes < policy.minMinutes) return { ok: false, error: "OVERTIME_BELOW_MINIMUM" };
  if (day.scheduleId) {
    const underReview = await db.punch.count({
      where: { companyId: params.companyId, employeeId: params.employee.id, scheduleId: day.scheduleId, status: "NEEDS_APPROVAL" },
    });
    if (underReview > 0) return { ok: false, error: "OVERTIME_PUNCH_UNDER_REVIEW" };
  }

  try {
    const created = await db.approvalRequest.create({
      data: {
        companyId: params.companyId,
        employeeId: params.employee.id,
        branchId: day.branchId ?? params.employee.branchId,
        date: dayKey,
        type: "OVERTIME",
        status: "PENDING",
        reason: params.reason,
        scheduleId: day.scheduleId,
        dedupeKey: overtimeDedupeKey(params.employee.id, dayKey),
        proposedMinutes: day.overtimeMinutes,
        requestedData: JSON.stringify({
          source: "MANUAL",
          shiftEnd: day.scheduledEnd?.toISOString() ?? null,
          clockOut: day.actualClockOut.toISOString(),
          proposedMinutes: day.overtimeMinutes,
        }),
        requestedById: params.actor.userId,
      },
    });
    await notifyApproversOfOvertime({
      companyId: params.companyId,
      employeeId: params.employee.id,
      requestId: created.id,
      minutes: day.overtimeMinutes,
      level: policy.level,
    });
    await logTenantEvent({
      companyId: params.companyId,
      actorId: params.actor.userId,
      actorEmail: params.actor.email,
      action: "APPROVAL_SUBMITTED",
      entityType: "ApprovalRequest",
      entityId: created.id,
      reason: "OVERTIME",
    });
    return { ok: true, requestId: created.id, minutes: day.overtimeMinutes };
  } catch (error) {
    if ((error as { code?: string })?.code === "P2002") return { ok: false, error: "OVERTIME_DUPLICATE" };
    throw error;
  }
}

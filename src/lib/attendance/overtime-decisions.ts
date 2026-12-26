/**
 * Deciding an OVERTIME ApprovalRequest. Used by the approvals screen action
 * and the mobile manager API.
 *
 * Approving or rejecting never touches punches or worked hours: it only
 * records the decision (who, when, why) and the approved minutes payroll uses.
 *
 * The approver may lower the minutes (never above the recorded overtime).
 * With two steps, the manager's approval moves the request to HR, which gives
 * the final approval; HR/owner may also decide directly at the first step.
 * A rejection at any step is final.
 */

import { db } from "@/lib/db";
import { guardPayrollWrite, tryPayrollMutationLock } from "@/lib/hr/payroll-guard";
import { normalizeDayKey } from "@/lib/time/tenant-time";
import { logTenantEvent } from "@/lib/auth/audit";
import { notifyUsers } from "@/lib/notifications/push";
import { employeeLoginUserIds, overtimeDeciderRole, overtimeHrUserIds, overtimeRequestPolicy } from "./overtime-requests";

export type OvertimeDecisionError =
  | "NOT_FOUND"
  | "NOT_PENDING"
  | "OWN_REQUEST"
  | "OUT_OF_SCOPE"
  | "WAITING_FOR_HR"
  | "REASON_REQUIRED"
  | "MINUTES_INVALID" | "PERIOD_CLOSED" | "PAYROLL_BUSY" | "OVERTIME_DATE_INVALID";

export type OvertimeDecisionResult =
  | { ok: true; outcome: "APPROVED" | "REJECTED" | "SENT_TO_HR"; minutes: number }
  | { ok: false; error: OvertimeDecisionError };

/** Minutes the approver may set: whole minutes from 1 up to the recorded overtime. */
export function validApprovedMinutes(value: number | null | undefined, proposed: number | null): number | null {
  const max = Math.max(0, proposed ?? 0);
  if (value === null || value === undefined) return max > 0 ? max : null;
  if (!Number.isInteger(value) || value < 1 || value > max) return null;
  return value;
}

export async function decideOvertimeRequest(params: {
  companyId: string;
  actor: { userId: string; role: string; email: string };
  requestId: string;
  decision: "APPROVED" | "REJECTED";
  notes?: string | null;
  /** Approved minutes; defaults to the previous step's minutes, else the recorded overtime. */
  minutes?: number | null;
  now?: Date;
}): Promise<OvertimeDecisionResult> {
  const notes = params.notes?.trim() || null;
  if (params.decision === "REJECTED" && (!notes || notes.length < 3)) return { ok: false, error: "REASON_REQUIRED" };

  const request = await db.approvalRequest.findFirst({
    where: { id: params.requestId, companyId: params.companyId, type: "OVERTIME" },
  });
  if (!request) return { ok: false, error: "NOT_FOUND" };
  if (request.status !== "PENDING") return { ok: false, error: "NOT_PENDING" };

  const [employee, settings] = await Promise.all([
    db.employee.findFirst({
      where: { id: request.employeeId, companyId: params.companyId },
      select: { id: true, userId: true, branchId: true, departmentId: true },
    }),
    db.companySettings.findUnique({
      where: { companyId: params.companyId },
      select: { overtimeApproverLevel: true, overtimeApprovalSteps: true },
    }),
  ]);
  if (!employee) return { ok: false, error: "NOT_FOUND" };
  const policy = overtimeRequestPolicy(settings);

  const decider = await overtimeDeciderRole({
    companyId: params.companyId,
    actorUserId: params.actor.userId,
    actorRole: params.actor.role,
    policy,
    step: request.approvalStep,
    employee,
    requestedById: request.requestedById,
    requestBranchId: request.branchId,
  });
  if (!decider.ok) return { ok: false, error: decider.block };

  const approved = params.decision === "APPROVED";
  let minutes = 0;
  if (approved) {
    const fallback = params.minutes ?? request.firstApprovedMinutes ?? null;
    const checked = validApprovedMinutes(fallback, request.proposedMinutes);
    if (checked === null) return { ok: false, error: "MINUTES_INVALID" };
    minutes = checked;
  }

  const now = params.now ?? new Date();
  // Manager approval in a two-step company: the request waits for HR.
  const toHr = approved && policy.steps === 2 && request.approvalStep < 2 && decider.role === "MANAGER";

  // Only a still-pending request at the same step changes: two people deciding
  // at once cannot both win.
  const where = { id: request.id, companyId: params.companyId, status: "PENDING" as const, approvalStep: request.approvalStep, updatedAt: request.updatedAt, proposedMinutes: request.proposedMinutes };
  const block = await db.$transaction(async tx => {
    if (approved) {
      if (!request.date) return "OVERTIME_DATE_INVALID" as const;
      const day = normalizeDayKey(request.date);
      const payroll = await guardPayrollWrite(tx, params.companyId, day, day);
      if (payroll) return payroll;
    } else if (!await tryPayrollMutationLock(tx, params.companyId)) return "PAYROLL_BUSY" as const;
    const updated = toHr
      ? await tx.approvalRequest.updateMany({
          where,
          data: {
            approvalStep: 2,
            firstApprovedById: params.actor.userId,
            firstApprovedAt: now,
            firstApprovedMinutes: minutes,
            managerNotes: notes,
          },
        })
      : await tx.approvalRequest.updateMany({
          where,
          data: {
            status: params.decision,
            approvedById: approved ? params.actor.userId : null,
            approvedAt: approved ? now : null,
            rejectedById: approved ? null : params.actor.userId,
            rejectedAt: approved ? null : now,
            managerNotes: notes ?? request.managerNotes,
            approvedMinutes: approved ? minutes : null,
          },
        });
    return updated.count === 0 ? "NOT_PENDING" as const : null;
  }, { isolationLevel: "ReadCommitted", timeout: 15_000 });
  if (block) return { ok: false, error: block };

  const outcome = toHr ? "SENT_TO_HR" : params.decision;
  const override = policy.steps === 2 && request.approvalStep < 2 && decider.role === "HR";
  await logTenantEvent({
    companyId: params.companyId,
    actorId: params.actor.userId,
    actorEmail: params.actor.email,
    action: approved ? "APPROVAL_APPROVED" : "APPROVAL_REJECTED",
    entityType: "ApprovalRequest",
    entityId: request.id,
    reason: "OVERTIME",
    beforeData: { step: request.approvalStep, proposedMinutes: request.proposedMinutes, firstApprovedMinutes: request.firstApprovedMinutes },
    afterData: {
      outcome,
      step: toHr ? 2 : request.approvalStep,
      approvedMinutes: approved ? minutes : 0,
      minutesChanged: approved && minutes !== (request.proposedMinutes ?? minutes),
      override,
      notes,
    },
  });

  if (toHr) {
    const recipients = await overtimeHrUserIds({ companyId: params.companyId, employee, exclude: [params.actor.userId] });
    const name = await db.employee.findFirst({ where: { id: employee.id }, select: { fullName: true, arabicName: true } });
    if (recipients.length > 0) {
      await notifyUsers(
        recipients.map((userId) => ({
          companyId: params.companyId,
          userId,
          eventType: "OVERTIME_AWAITING_HR",
          title: name?.arabicName ? `${name.arabicName} · ${name.fullName}` : name?.fullName ?? "",
          body: JSON.stringify({ minutes }),
          link: `/approvals/${request.id}`,
        })),
      );
    }
    return { ok: true, outcome, minutes };
  }

  const employeeLogins = await employeeLoginUserIds(params.companyId, employee.id, employee.userId);
  await notifyUsers(
    employeeLogins.map((userId) => ({
      companyId: params.companyId,
      userId,
      eventType: approved ? "OVERTIME_APPROVED" : "OVERTIME_REJECTED",
      title: approved ? "OVERTIME_APPROVED" : "OVERTIME_REJECTED",
      body: JSON.stringify({ minutes: approved ? minutes : request.proposedMinutes, notes }),
      link: `/requests`,
    })),
  );
  return { ok: true, outcome: params.decision, minutes };
}

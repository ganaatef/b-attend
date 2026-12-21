/**
 * Deciding an OVERTIME ApprovalRequest. Used by the approvals screen action.
 * Approving or rejecting never touches punches or worked hours: it only
 * records the decision (who, when, why) and the approved minutes payroll uses.
 */

import { db } from "@/lib/db";
import { logTenantEvent } from "@/lib/auth/audit";
import { employeeLoginUserIds, overtimeDecisionBlock, overtimeRequestPolicy } from "./overtime-requests";

export type OvertimeDecisionError =
  | "NOT_FOUND"
  | "NOT_PENDING"
  | "OWN_REQUEST"
  | "OUT_OF_SCOPE"
  | "REASON_REQUIRED";

export async function decideOvertimeRequest(params: {
  companyId: string;
  actor: { userId: string; role: string; email: string };
  requestId: string;
  decision: "APPROVED" | "REJECTED";
  notes?: string | null;
  now?: Date;
}): Promise<{ ok: true } | { ok: false; error: OvertimeDecisionError }> {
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
    db.companySettings.findUnique({ where: { companyId: params.companyId }, select: { overtimeApproverLevel: true } }),
  ]);
  if (!employee) return { ok: false, error: "NOT_FOUND" };

  const block = await overtimeDecisionBlock({
    companyId: params.companyId,
    actorUserId: params.actor.userId,
    actorRole: params.actor.role,
    level: overtimeRequestPolicy(settings).level,
    employee,
    requestedById: request.requestedById,
    requestBranchId: request.branchId,
  });
  if (block) return { ok: false, error: block };

  const now = params.now ?? new Date();
  const approved = params.decision === "APPROVED";
  // Only a still-pending request changes: two managers deciding at once
  // cannot both win.
  const updated = await db.approvalRequest.updateMany({
    where: { id: request.id, companyId: params.companyId, status: "PENDING" },
    data: {
      status: params.decision,
      approvedById: approved ? params.actor.userId : null,
      approvedAt: approved ? now : null,
      rejectedById: approved ? null : params.actor.userId,
      rejectedAt: approved ? null : now,
      managerNotes: notes,
      approvedMinutes: approved ? request.proposedMinutes ?? null : null,
    },
  });
  if (updated.count === 0) return { ok: false, error: "NOT_PENDING" };

  await logTenantEvent({
    companyId: params.companyId,
    actorId: params.actor.userId,
    actorEmail: params.actor.email,
    action: approved ? "APPROVAL_APPROVED" : "APPROVAL_REJECTED",
    entityType: "ApprovalRequest",
    entityId: request.id,
    reason: "OVERTIME",
    afterData: { status: params.decision, approvedMinutes: approved ? request.proposedMinutes : 0, notes },
  });

  const employeeLogins = await employeeLoginUserIds(params.companyId, employee.id, employee.userId);
  for (const userId of employeeLogins) {
    await db.notification.create({
      data: {
        companyId: params.companyId,
        userId,
        channel: "IN_APP",
        eventType: approved ? "OVERTIME_APPROVED" : "OVERTIME_REJECTED",
        title: approved ? "OVERTIME_APPROVED" : "OVERTIME_REJECTED",
        body: JSON.stringify({ minutes: request.proposedMinutes, notes }),
        link: `/requests`,
      },
    });
  }
  return { ok: true };
}

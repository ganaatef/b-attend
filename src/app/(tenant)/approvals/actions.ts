"use server";

/**
 * TeamLano approvals Server Actions — Phase 5.
 *
 * Employee submits request → authorized manager/HR approves/rejects → side effects on AttendanceDay.
 */

import { managerDecide } from "@/lib/mobile/manager";
import { decideInboxBatch, type InboxDecision, type InboxFailure } from "@/lib/approvals/inbox-batch";
export type { InboxDecision } from "@/lib/approvals/inbox-batch";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { hasClosedPayrollRange } from "@/lib/hr/payroll-period";
import { recalculateAttendanceDay } from "@/lib/attendance/engine";
import { getManagedBranchIds } from "@/lib/hr/permissions";
import { CLOCK_FIX_TYPES, decideClockFixRequest } from "@/lib/attendance/clock-fix-decisions";
import { dayKeyFromYmd, isYmd, normalizeDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { decideOvertimeRequest } from "@/lib/attendance/overtime-decisions";
import { submitOvertimeRequest } from "@/lib/attendance/overtime-submit";
import {
  employeeLoginUserIds,
  syncAutoOvertimeRequest,
  notifyApproversOfOvertime,
  overtimeDedupeKey,
  overtimeRequestPolicy,
  shiftUsesRequests,
} from "@/lib/attendance/overtime-requests";

async function requireTenant() {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) throw new Error("FORBIDDEN");
  // Re-materialize tenantId as a required string so TypeScript carries the
  // runtime guard across action boundaries instead of widening it back to the
  // optional session shape.
  return { ...s, tenantId: s.tenantId };
}

function isLeaveRequest(type: string) {
  return type === "LEAVE_REQUEST";
}

function requestPermission(type: string, mode: "self" | "manage" | "approve") {
  if (isLeaveRequest(type)) {
    if (mode === "self") return "leave.self.request" as const;
    if (mode === "manage") return "leave.manage" as const;
    return "leave.approve" as const;
  }
  if (mode === "self") return "attendance.self.request" as const;
  if (mode === "manage") return "attendance.manage" as const;
  return "attendance.approve" as const;
}

// ─────────────────────────────────────────────
// Submit request
// ─────────────────────────────────────────────

const SubmitRequestSchema = z.object({
  type: z.enum(["MANUAL_CLOCK_IN", "MANUAL_CLOCK_OUT", "OUTSIDE_GEOFENCE", "MISSING_CLOCK_OUT", "OVERTIME", "ATTENDANCE_ADJUSTMENT", "LEAVE_REQUEST", "PERMISSION_REQUEST"]),
  employeeId: z.string().min(1),
  branchId: z.string().optional(),
  date: z.string().min(1),
  reason: z.string().min(5, "Provide a clear reason (at least 5 characters)"),
  requestedClockIn: z.string().optional(),
  requestedClockOut: z.string().optional(),
  dateTo: z.string().optional(),
  fromTime: z.string().optional(),
  toTime: z.string().optional(),
});

export async function submitRequestAction(prev: any, formData: FormData) {
  try {
    const s = await requireTenant();
    const parsed = SubmitRequestSchema.safeParse({
      type: formData.get("type"),
      employeeId: formData.get("employeeId"),
      branchId: formData.get("branchId") || undefined,
      date: formData.get("date"),
      reason: formData.get("reason"),
      requestedClockIn: formData.get("requestedClockIn") || undefined,
      requestedClockOut: formData.get("requestedClockOut") || undefined,
      dateTo: formData.get("dateTo") || undefined,
      fromTime: formData.get("fromTime") || undefined,
      toTime: formData.get("toTime") || undefined,
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const d = parsed.data;
    // The typed leave workflow is the only one which validates evidence,
    // overlap and the employee balance. Never create an untyped leave.
    if (d.type === "LEAVE_REQUEST") return { ok: false, error: "Use My Leave to choose the leave type and dates" };
    if (d.type === "ATTENDANCE_ADJUSTMENT" || d.type === "OUTSIDE_GEOFENCE") return { ok: false, error: "Use a manual clock-in or clock-out request for a missing punch" };
    // Request dates are tenant calendar dates, stored as their UTC-midnight key.
    if (!isYmd(d.date) || (d.dateTo && !isYmd(d.dateTo))) return { ok: false, error: "Invalid date" };
    const hmRe = /^([01]?\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
    if ([d.requestedClockIn, d.requestedClockOut, d.fromTime, d.toTime].some((v) => v && !hmRe.test(v))) {
      return { ok: false, error: "Invalid time" };
    }

    if ((d.type === "MANUAL_CLOCK_IN" && !d.requestedClockIn) || ((d.type === "MANUAL_CLOCK_OUT" || d.type === "MISSING_CLOCK_OUT") && !d.requestedClockOut)) {
      return { ok: false, error: "Enter the actual punch time" };
    }

    const employee = await db.employee.findFirst({
      where: { id: d.employeeId, companyId: s.tenantId, deletedAt: null },
    });
    if (!employee) return { ok: false, error: "Employee not found" };

    // Never trust a caller-supplied branch for an employee-scoped request.
    if (d.branchId && d.branchId !== employee.branchId) {
      return { ok: false, error: "Employee does not belong to the selected branch" };
    }

    const isSelf = employee.userId === s.sub;
    const permission = requestPermission(d.type, isSelf ? "self" : "manage");
    const authorization = await evaluatePermission({
      companyId: s.tenantId,
      userId: s.sub,
      legacyRole: s.role,
      permission,
      scope: {
        branchId: employee.branchId,
        departmentId: employee.departmentId,
        targetEmployeeId: employee.id,
        targetUserId: employee.userId,
      },
    });
    if (!authorization.allowed) {
      return {
        ok: false,
        error: s.role === "EMPLOYEE" && !isSelf
          ? "You can only submit requests for yourself"
          : "You do not have permission to submit this request",
      };
    }

    if (d.type === "OVERTIME") {
      const settings = await db.companySettings.findUnique({ where: { companyId: s.tenantId } });
      if (overtimeRequestPolicy(settings).active) {
        const result = await submitOvertimeRequest({
          companyId: s.tenantId,
          actor: { userId: s.sub, email: s.email },
          employee: { id: employee.id, branchId: employee.branchId },
          ymd: d.date,
          reason: d.reason,
        });
        if (!result.ok) {
          const messages: Record<string, string> = {
            OVERTIME_OFF: "Overtime requests are off",
            OVERTIME_NO_DAY: "No recorded overtime for that day",
            OVERTIME_BELOW_MINIMUM: "Overtime is below the company minimum",
            OVERTIME_DUPLICATE: "There is already an overtime request for that day",
            OVERTIME_PUNCH_UNDER_REVIEW: "A punch of that shift is still under review",
          };
          return { ok: false, errorCode: result.error, error: messages[result.error] };
        }
        revalidatePath("/approvals");
        revalidatePath("/requests");
        return { ok: true };
      }
    }

    const requestedData: any = {};
    if (d.requestedClockIn) requestedData.clockIn = d.requestedClockIn;
    if (d.requestedClockOut) requestedData.clockOut = d.requestedClockOut;
    if (d.dateTo) requestedData.dateTo = d.dateTo;
    if (d.fromTime) requestedData.fromTime = d.fromTime;
    if (d.toTime) requestedData.toTime = d.toTime;

    const req = await db.approvalRequest.create({
      data: {
        companyId: s.tenantId,
        employeeId: d.employeeId,
        branchId: employee.branchId,
        date: dayKeyFromYmd(d.date),
        type: d.type,
        reason: d.reason,
        requestedData: Object.keys(requestedData).length > 0 ? JSON.stringify(requestedData) : null,
        status: "PENDING",
        requestedById: s.sub,
      },
    });

    await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "APPROVAL_SUBMITTED", entityType: "ApprovalRequest", entityId: req.id, reason: d.type });
    revalidatePath("/approvals");
    revalidatePath("/requests");
    return { ok: true };
  } catch (e) {
    console.error("[actions] submitRequestAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

// ─────────────────────────────────────────────
// Approve / Reject
// ─────────────────────────────────────────────

const DecideSchema = z.object({
  requestId: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED"]),
  managerNotes: z.string().optional(),
  approvedMinutes: z.coerce.number().int().optional(),
});

export async function decideRequestAction(prev: any, formData: FormData) {
  try {
    const s = await requireTenant();
    const parsed = DecideSchema.safeParse({
      requestId: formData.get("requestId"),
      decision: formData.get("decision"),
      managerNotes: formData.get("managerNotes") || undefined,
      approvedMinutes: formData.get("approvedMinutes") || undefined,
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const { requestId, decision, managerNotes, approvedMinutes } = parsed.data;

    const req = await db.approvalRequest.findFirst({ where: { id: requestId, companyId: s.tenantId } });
    if (!req) return { ok: false, error: "Request not found" };
    if (req.status !== "PENDING") return { ok: false, error: "Request is no longer pending" };

    // Four-eyes rule: nobody may approve or reject their own request.
    if (req.requestedById === s.sub) {
      return { ok: false, errorCode: "OWN_REQUEST", error: "You cannot approve or reject your own request" };
    }

    if (req.type === "OVERTIME") {
      const result = await decideOvertimeRequest({
        companyId: s.tenantId,
        actor: { userId: s.sub, role: s.role, email: s.email },
        requestId,
        decision,
        notes: managerNotes,
        minutes: approvedMinutes ?? null,
      });
      if (!result.ok) {
        const messages: Record<string, string> = {
          NOT_FOUND: "Request not found",
          NOT_PENDING: "Request is no longer pending",
          OWN_REQUEST: "You cannot approve or reject your own request",
          OUT_OF_SCOPE: "This request is outside the scope you can approve",
          WAITING_FOR_HR: "This request is waiting for HR's final approval",
          REASON_REQUIRED: "Write the reason for rejecting",
          PAYROLL_BUSY: "Payroll is being reviewed or attendance is being saved. Refresh and try again.",
          PERIOD_CLOSED: "Payroll for these dates is approved or locked. Ask payroll to review it before changing attendance",
          OVERTIME_DATE_INVALID: "Overtime request has no work date. Reject and ask the employee to submit the actual date.",
          MINUTES_INVALID: "Approved minutes must be between 1 and the recorded overtime",
        };
        return { ok: false, errorCode: result.error, error: messages[result.error] };
      }
      revalidatePath("/approvals");
      revalidatePath(`/approvals/${requestId}`);
      revalidatePath("/requests");
      revalidatePath("/notifications");
      return { ok: true };
    }

    if ((CLOCK_FIX_TYPES as readonly string[]).includes(req.type)) {
      const result = await decideClockFixRequest({ companyId: s.tenantId, actor: { userId: s.sub, role: s.role, email: s.email }, requestId, approve: decision === "APPROVED", notes: managerNotes ?? null });
      if (!result.ok) return { ok: false, error: result.error, errorCode: result.error };
      for (const path of ["/approvals", `/approvals/${requestId}`, "/requests", "/live", "/dashboard", "/notifications"]) revalidatePath(path);
      return { ok: true };
    }

    const employee = await db.employee.findFirst({
      where: { id: req.employeeId, companyId: s.tenantId, deletedAt: null },
      select: { id: true, branchId: true, departmentId: true, divisionId: true, userId: true },
    });
    if (!employee) return { ok: false, error: "Employee not found" };
    if ((await employeeLoginUserIds(s.tenantId, employee.id, employee.userId)).includes(s.sub)) {
      return { ok: false, errorCode: "OWN_REQUEST", error: "You cannot approve or reject your own request" };
    }

    const authorization = await evaluatePermission({
      companyId: s.tenantId,
      userId: s.sub,
      legacyRole: s.role,
      permission: requestPermission(req.type, "approve"),
      scope: {
        branchId: req.branchId ?? employee.branchId,
        departmentId: employee.departmentId,
        divisionId: employee.divisionId,
        targetEmployeeId: employee.id,
        targetUserId: employee.userId,
      },
    });
    if (!authorization.allowed) {
      return { ok: false, error: "You do not have permission to approve or reject this request" };
    }

    // During IAM migration, legacy branch-manager fallback must retain the old
    // branch boundary. Provisioned/custom IAM assignments are already scope-
    // checked by evaluatePermission above.
    if (authorization.source === "legacy" && s.role === "BRANCH_MANAGER") {
      const managedBranchIds = await getManagedBranchIds(s.sub, s.tenantId);
      const requestBranchId = req.branchId ?? employee.branchId;
      if (!requestBranchId || !managedBranchIds.includes(requestBranchId)) {
        return { ok: false, error: "You can only approve requests for your branch" };
      }
    }

    // Old untyped leave and unlinked punch requests must not mark attendance
    // approved without an actionable record. Reject and refile via the real flow.
    if (decision === "APPROVED" && req.type === "LEAVE_REQUEST") return { ok: false, errorCode: "LEGACY_LEAVE_UNTYPED", error: "LEGACY_LEAVE_UNTYPED" };
    if (decision === "APPROVED" && ["ATTENDANCE_ADJUSTMENT", "OUTSIDE_GEOFENCE"].includes(req.type) && !req.relatedPunchId) return { ok: false, errorCode: "PUNCH_REVIEW_MISSING", error: "PUNCH_REVIEW_MISSING" };
    const timeZone = await getCompanyTimeZone(s.tenantId);
    const result = await db.$transaction(async tx => {
      // Validate the exact linked record before claiming the request. Neither
      // the request nor the punch may already have been decided elsewhere.
      const punch = req.relatedPunchId ? await tx.punch.findFirst({
        where: { id: req.relatedPunchId, companyId: s.tenantId, employeeId: req.employeeId },
        select: { id: true, status: true },
      }) : null;
      if (req.relatedPunchId && (!punch || !req.date)) {
        return { ok: false as const, error: "PUNCH_REVIEW_MISSING" as const };
      }
      if (punch && req.date && await hasClosedPayrollRange(s.tenantId, normalizeDayKey(req.date), normalizeDayKey(req.date), tx)) return { ok: false as const, error: "PERIOD_CLOSED" as const };
      if (punch && punch.status !== "NEEDS_APPROVAL") return { ok: false as const, error: "PUNCH_REVIEW_CHANGED" as const };
      const decided = await tx.approvalRequest.updateMany({
        where: { id: requestId, companyId: s.tenantId, status: "PENDING" },
        data: {
          status: decision,
          approvedById: decision === "APPROVED" ? s.sub : null,
          approvedAt: decision === "APPROVED" ? new Date() : null,
          rejectedById: decision === "REJECTED" ? s.sub : null,
          rejectedAt: decision === "REJECTED" ? new Date() : null,
          managerNotes: managerNotes ?? null,
        },
      });
      if (decided.count !== 1) return { ok: false as const, error: "NOT_PENDING" as const };
      if (!punch || !req.date) return { ok: true as const, attendance: null };
      const resolved = await tx.punch.updateMany({
        where: { id: punch.id, companyId: s.tenantId, employeeId: req.employeeId, status: "NEEDS_APPROVAL" },
        data: { status: decision === "APPROVED" ? "ACCEPTED" : "REJECTED" },
      });
      if (resolved.count !== 1) throw new Error("PUNCH_REVIEW_CHANGED");
      await tx.attendanceTrustAssessment.updateMany({
        where: { companyId: s.tenantId, punchId: punch.id },
        data: { reviewStatus: decision === "APPROVED" ? "APPROVED" : "REJECTED", reviewedById: s.sub, reviewedAt: new Date(), reviewNotes: managerNotes ?? null },
      });
      const attendance = await recalculateAttendanceDay({ employeeId: req.employeeId, date: normalizeDayKey(req.date), timeZone }, tx);
      return { ok: true as const, attendance };
    }, { isolationLevel: "Serializable" }).catch((error: unknown) => {
      if ((error instanceof Error && error.message === "PUNCH_REVIEW_CHANGED") || (typeof error === "object" && error !== null && "code" in error && error.code === "P2034")) return { ok: false as const, error: "PUNCH_REVIEW_CHANGED" as const };
      throw error;
    });
    if (!result.ok) return { ok: false, errorCode: result.error, error: result.error };
    if (result.attendance) await syncAutoOvertimeRequest(result.attendance).catch(error => console.error("[attendance] overtime request sync failed", error));

    await logTenantEvent({
      companyId: s.tenantId,
      actorId: s.sub,
      actorEmail: s.email,
      action: decision === "APPROVED" ? "APPROVAL_APPROVED" : "APPROVAL_REJECTED",
      entityType: "ApprovalRequest",
      entityId: requestId,
      reason: req.type,
      afterData: req.relatedPunchId ? { relatedPunchId: req.relatedPunchId, punchStatus: decision === "APPROVED" ? "ACCEPTED" : "REJECTED" } : undefined,
    });
    revalidatePath("/approvals");
    revalidatePath(`/approvals/${requestId}`);
    revalidatePath("/live");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (e) {
    console.error("[actions] decideRequestAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

export async function cancelRequestAction(requestId: string) {
  try {
    const s = await requireTenant();
    const req = await db.approvalRequest.findFirst({ where: { id: requestId, companyId: s.tenantId } });
    if (!req) return { ok: false, error: "Request not found" };
    if (req.status !== "PENDING") return { ok: false, error: "Only pending requests can be cancelled" };

    // The original requester may always withdraw a still-pending request. Any
    // other user needs scoped team-management permission for the subject.
    if (req.requestedById !== s.sub) {
      const employee = await db.employee.findFirst({
        where: { id: req.employeeId, companyId: s.tenantId, deletedAt: null },
        select: { branchId: true, departmentId: true, userId: true },
      });
      if (!employee) return { ok: false, error: "Employee not found" };
      const authorization = await evaluatePermission({
        companyId: s.tenantId,
        userId: s.sub,
        legacyRole: s.role,
        permission: requestPermission(req.type, "manage"),
        scope: {
          branchId: req.branchId ?? employee.branchId,
          departmentId: employee.departmentId,
          targetEmployeeId: req.employeeId,
          targetUserId: employee.userId,
        },
      });
      if (!authorization.allowed) return { ok: false, error: "You do not have permission to cancel this request" };
    }

    const cancelled = await db.approvalRequest.updateMany({ where: { id: requestId, companyId: s.tenantId, status: "PENDING" }, data: { status: "CANCELLED", dedupeKey: null } });
    if (cancelled.count !== 1) return { ok: false, error: "Only pending requests can be cancelled" };
    await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "APPROVAL_REJECTED", entityType: "ApprovalRequest", entityId: requestId, reason: "Cancelled by user" });
    revalidatePath("/approvals");
    revalidatePath("/requests");
    return { ok: true };
  } catch (e) {
    console.error("[actions] cancelRequestAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

/** Decides one or several waiting requests; each goes through its own rules. */
export async function decideInboxAction(items: InboxDecision[], approve: boolean, notes?: string, workedConfirmed = false): Promise<{ ok: number; failed: InboxFailure[] }> {
  const s = await requireTenant();
  const self = await db.employee.findFirst({ where: { companyId: s.tenantId, userId: s.sub, deletedAt: null }, select: { id: true } });
  const actor = { companyId: s.tenantId!, userId: s.sub, role: s.role!, email: s.email, employeeId: self?.id ?? "" };
  const result = await decideInboxBatch(items, item => managerDecide(actor, { ...item, approve, notes, workedConfirmed }));
  for (const path of ["/approvals", "/hr/leaves", "/hr/advances", "/missions", "/schedules/swaps", "/dashboard"]) revalidatePath(path);
  return result;
}

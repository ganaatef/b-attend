"use server";

/**
 * Missions (مأمورية): an employee asks for off-site work days; a manager with
 * attendance.approve for that employee approves or rejects. On an approved
 * mission day a punch outside the geofence is accepted.
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { canApproveAttendanceFor } from "@/lib/attendance/attendance-authz";
import { createMissionRequest, MISSION_ERROR_MESSAGES } from "@/lib/attendance/missions";
import { canCancelMission } from "@/lib/attendance/mission-rules";
import { tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

export type MissionActionState = { ok: boolean; error?: string; errorCode?: string };

async function requireTenant() {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) throw new Error("UNAUTHENTICATED");
  return { ...s, tenantId: s.tenantId };
}

function revalidateMissions() {
  revalidatePath("/missions");
  revalidatePath("/requests");
  revalidatePath("/approvals");
}

const RequestSchema = z.object({
  date: z.string().min(1),
  endDate: z.string().optional(),
  reason: z.string().trim().min(3).max(500),
  location: z.string().trim().max(200).optional(),
});

/** The signed-in employee asks for a mission for themselves. */
export async function requestMissionAction(_prev: MissionActionState, formData: FormData): Promise<MissionActionState> {
  try {
    const s = await requireTenant();
    const parsed = RequestSchema.safeParse({
      date: formData.get("date"),
      endDate: (formData.get("endDate") as string | null) || undefined,
      reason: formData.get("reason"),
      location: (formData.get("location") as string | null) || undefined,
    });
    if (!parsed.success) return { ok: false, errorCode: "INVALID", error: parsed.error.issues[0]?.message };
    const employee = await db.employee.findFirst({
      where: { companyId: s.tenantId, userId: s.sub, deletedAt: null, status: "ACTIVE" },
      select: { id: true, branchId: true, departmentId: true, userId: true },
    });
    if (!employee) return { ok: false, errorCode: "NO_EMPLOYEE", error: "No employee profile linked to your account" };
    const allowed = await evaluatePermission({
      companyId: s.tenantId, userId: s.sub, legacyRole: s.role, permission: "attendance.self.request",
      scope: { branchId: employee.branchId, departmentId: employee.departmentId, targetUserId: employee.userId },
    });
    if (!allowed.allowed) return { ok: false, errorCode: "FORBIDDEN", error: "Permission denied" };

    const todayYmd = tenantYmd(new Date(), await getCompanyTimeZone(s.tenantId));
    const result = await createMissionRequest({
      companyId: s.tenantId,
      employeeId: employee.id,
      startYmd: parsed.data.date,
      endYmd: parsed.data.endDate,
      reason: parsed.data.reason,
      location: parsed.data.location,
      requestedById: s.sub,
      todayYmd,
    });
    if (!result.ok) return { ok: false, errorCode: result.code, error: MISSION_ERROR_MESSAGES[result.code] };
    await logTenantEvent({
      companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "MISSION_REQUESTED", entityType: "MissionRequest", entityId: result.mission.id,
      afterData: { employeeId: employee.id, date: parsed.data.date, endDate: parsed.data.endDate ?? null, location: parsed.data.location ?? null },
    });
    revalidateMissions();
    return { ok: true };
  } catch (e) {
    console.error("[missions] requestMissionAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

/** The requester withdraws a pending mission, or an approved one that hasn't started. */
export async function cancelMissionAction(missionId: string): Promise<MissionActionState> {
  try {
    const s = await requireTenant();
    const mission = await db.missionRequest.findFirst({
      where: { id: missionId, companyId: s.tenantId },
      include: { employee: { select: { userId: true, branchId: true, departmentId: true } } },
    });
    if (!mission) return { ok: false, errorCode: "NOT_FOUND", error: "Mission not found" };
    const isOwn = mission.employee.userId === s.sub;
    if (!isOwn && !(await canApproveAttendanceFor({ companyId: s.tenantId, userId: s.sub, legacyRole: s.role, employee: mission.employee }))) {
      return { ok: false, errorCode: "FORBIDDEN", error: "Permission denied" };
    }
    const todayYmd = tenantYmd(new Date(), await getCompanyTimeZone(s.tenantId));
    if (!canCancelMission({ status: mission.status, startYmd: ymdFromDayKey(mission.date) }, todayYmd)) {
      return { ok: false, errorCode: "NOT_CANCELLABLE", error: "This mission can no longer be cancelled" };
    }
    const updated = await db.missionRequest.updateMany({ where: { id: mission.id, status: mission.status }, data: { status: "CANCELLED" } });
    if (updated.count !== 1) return { ok: false, errorCode: "NOT_CANCELLABLE", error: "This mission can no longer be cancelled" };
    await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "MISSION_CANCELLED", entityType: "MissionRequest", entityId: mission.id, beforeData: { status: mission.status } });
    revalidateMissions();
    return { ok: true };
  } catch (e) {
    console.error("[missions] cancelMissionAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

const DecideSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  notes: z.string().trim().max(500).optional(),
});

/** A manager approves or rejects a pending mission of an employee in their scope. */
export async function decideMissionAction(missionId: string, _prev: MissionActionState, formData: FormData): Promise<MissionActionState> {
  try {
    const s = await requireTenant();
    const parsed = DecideSchema.safeParse({ decision: formData.get("decision"), notes: (formData.get("notes") as string | null) || undefined });
    if (!parsed.success) return { ok: false, errorCode: "INVALID", error: "Invalid decision" };
    const mission = await db.missionRequest.findFirst({
      where: { id: missionId, companyId: s.tenantId },
      include: { employee: { select: { userId: true, branchId: true, departmentId: true } } },
    });
    if (!mission) return { ok: false, errorCode: "NOT_FOUND", error: "Mission not found" };
    if (mission.status !== "PENDING") return { ok: false, errorCode: "NOT_PENDING", error: "Request is not pending" };
    // Four-eyes: nobody decides their own mission.
    if (mission.requestedById === s.sub || mission.employee.userId === s.sub) {
      return { ok: false, errorCode: "OWN_REQUEST", error: "You cannot approve or reject your own request" };
    }
    if (!(await canApproveAttendanceFor({ companyId: s.tenantId, userId: s.sub, legacyRole: s.role, employee: mission.employee }))) {
      return { ok: false, errorCode: "FORBIDDEN", error: "You do not have permission to approve or reject this request" };
    }
    const updated = await db.missionRequest.updateMany({
      where: { id: mission.id, status: "PENDING" },
      data: { status: parsed.data.decision, decidedById: s.sub, decidedAt: new Date(), decisionNotes: parsed.data.notes ?? null },
    });
    if (updated.count !== 1) return { ok: false, errorCode: "NOT_PENDING", error: "Request is not pending" };
    await logTenantEvent({
      companyId: s.tenantId, actorId: s.sub, actorEmail: s.email,
      action: parsed.data.decision === "APPROVED" ? "MISSION_APPROVED" : "MISSION_REJECTED",
      entityType: "MissionRequest", entityId: mission.id, reason: parsed.data.notes,
    });
    revalidateMissions();
    return { ok: true };
  } catch (e) {
    console.error("[missions] decideMissionAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

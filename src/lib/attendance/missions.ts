/**
 * Mission requests (database). Shared by the web pages and the mobile API;
 * callers check permissions and write their own audit entries.
 */

import { db } from "@/lib/db";
import { logTenantEvent } from "@/lib/auth/audit";
import { notifyRequestCreated, notifyRequestDecided } from "@/lib/notifications/request-events";
import { canApproveAttendanceFor } from "./attendance-authz";
import { dayKeyFromYmd, normalizeDayKey, ymdFromDayKey } from "@/lib/time/tenant-time";
import { validateMissionDates, type MissionDateError } from "./mission-rules";

export type CreateMissionError = MissionDateError | "OVERLAPPING_MISSION";

/** The employee's APPROVED mission covering the attendance day `dayKey`, if any. */
export async function findApprovedMission(companyId: string, employeeId: string, dayKey: Date): Promise<{ id: string } | null> {
  const key = normalizeDayKey(dayKey);
  return db.missionRequest.findFirst({
    where: {
      companyId,
      employeeId,
      status: "APPROVED",
      date: { lte: key },
      OR: [{ endDate: null, date: key }, { endDate: { gte: key } }],
    },
    select: { id: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function createMissionRequest(input: {
  companyId: string;
  employeeId: string;
  startYmd: string;
  endYmd?: string | null;
  reason: string;
  location?: string | null;
  requestedById: string | null;
  todayYmd: string;
}) {
  const dates = validateMissionDates({ startYmd: input.startYmd, endYmd: input.endYmd, todayYmd: input.todayYmd });
  if (!dates.ok) return { ok: false as const, code: dates.error as CreateMissionError };
  const start = dayKeyFromYmd(dates.startYmd);
  const end = dayKeyFromYmd(dates.endYmd);

  // A pending or approved mission already covering any of these days.
  const overlap = await db.missionRequest.findFirst({
    where: {
      companyId: input.companyId,
      employeeId: input.employeeId,
      status: { in: ["PENDING", "APPROVED"] },
      date: { lte: end },
      OR: [{ endDate: null, date: { gte: start } }, { endDate: { gte: start } }],
    },
    select: { id: true },
  });
  if (overlap) return { ok: false as const, code: "OVERLAPPING_MISSION" as CreateMissionError };

  const mission = await db.missionRequest.create({
    data: {
      companyId: input.companyId,
      employeeId: input.employeeId,
      date: start,
      endDate: dates.endYmd === dates.startYmd ? null : end,
      reason: input.reason.trim(),
      location: input.location?.trim() || null,
      status: "PENDING",
      requestedById: input.requestedById,
    },
  });
  await notifyRequestCreated({ companyId: input.companyId, employeeId: input.employeeId, kind: "MISSION", facts: { date: dates.startYmd, endDate: dates.endYmd, title: mission.location }, exclude: input.requestedById });
  return { ok: true as const, mission };
}

export type DecideMissionError = "NOT_FOUND" | "NOT_PENDING" | "OWN_REQUEST" | "OUT_OF_SCOPE";

/** A manager approves or rejects a pending mission (website and staff app). */
export async function decideMission(input: {
  companyId: string;
  actor: { userId: string; role: string; email: string };
  missionId: string;
  approve: boolean;
  notes: string | null;
}): Promise<{ ok: true } | { ok: false; error: DecideMissionError }> {
  const { companyId, actor } = input;
  const mission = await db.missionRequest.findFirst({
    where: { id: input.missionId, companyId },
    include: { employee: { select: { id: true, userId: true, branchId: true, departmentId: true, divisionId: true } } },
  });
  if (!mission) return { ok: false, error: "NOT_FOUND" };
  if (mission.status !== "PENDING") return { ok: false, error: "NOT_PENDING" };
  // Four-eyes: nobody decides their own mission.
  if (mission.requestedById === actor.userId || mission.employee.userId === actor.userId) return { ok: false, error: "OWN_REQUEST" };
  if (!(await canApproveAttendanceFor({ companyId, userId: actor.userId, legacyRole: actor.role, employee: mission.employee }))) return { ok: false, error: "OUT_OF_SCOPE" };
  const updated = await db.missionRequest.updateMany({
    where: { id: mission.id, companyId, status: "PENDING" },
    data: { status: input.approve ? "APPROVED" : "REJECTED", decidedById: actor.userId, decidedAt: new Date(), decisionNotes: input.notes },
  });
  if (updated.count !== 1) return { ok: false, error: "NOT_PENDING" };
  await logTenantEvent({
    companyId, actorId: actor.userId, actorEmail: actor.email, action: input.approve ? "MISSION_APPROVED" : "MISSION_REJECTED",
    entityType: "MissionRequest", entityId: mission.id, reason: input.notes ?? undefined,
  });
  await notifyRequestDecided({ companyId, employeeId: mission.employeeId, kind: "MISSION", approved: input.approve, facts: { date: ymdFromDayKey(mission.date), notes: input.notes } });
  return { ok: true };
}

/** API / page shape of a mission. */
export function serializeMission(m: {
  id: string;
  date: Date;
  endDate: Date | null;
  reason: string;
  location: string | null;
  status: string;
  decisionNotes: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: m.id,
    date: ymdFromDayKey(m.date),
    endDate: m.endDate ? ymdFromDayKey(m.endDate) : null,
    reason: m.reason,
    location: m.location,
    status: m.status,
    decisionNotes: m.decisionNotes,
    decidedAt: m.decidedAt,
    createdAt: m.createdAt,
  };
}

export const MISSION_ERROR_MESSAGES: Record<CreateMissionError, string> = {
  INVALID_DATE: "Invalid date",
  END_BEFORE_START: "End date must be on or after start date",
  MISSION_TOO_LONG: "A mission can be at most 31 days",
  MISSION_TOO_OLD: "A mission can start at most 7 days ago",
  MISSION_TOO_FAR_AHEAD: "A mission can start at most 90 days ahead",
  OVERLAPPING_MISSION: "You already have a mission on these days",
};

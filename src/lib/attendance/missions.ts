/**
 * Mission requests (database). Shared by the web pages and the mobile API;
 * callers check permissions and write their own audit entries.
 */

import { db } from "@/lib/db";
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
  return { ok: true as const, mission };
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

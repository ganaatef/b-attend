/**
 * Mission (مأمورية) rules with no database access.
 *
 * A mission covers tenant calendar dates [date, endDate] (endDate null = one
 * day). On an APPROVED mission day a self-service punch outside the geofence
 * is accepted without a review, whatever the distance; a mocked location is
 * still rejected. Without an approved mission nothing changes.
 */

import { addDaysYmd, isYmd } from "@/lib/time/tenant-time";

/** Longest mission in days. */
export const MAX_MISSION_DAYS = 31;
/** How far back a mission can be asked for (to record yesterday's errand). */
export const MISSION_BACKDATE_DAYS = 7;
/** How far ahead a mission can be asked for. */
export const MISSION_AHEAD_DAYS = 90;

export type MissionDateError = "INVALID_DATE" | "END_BEFORE_START" | "MISSION_TOO_LONG" | "MISSION_TOO_OLD" | "MISSION_TOO_FAR_AHEAD";

export function validateMissionDates(input: { startYmd: string; endYmd?: string | null; todayYmd: string }): { ok: true; startYmd: string; endYmd: string } | { ok: false; error: MissionDateError } {
  const endYmd = input.endYmd || input.startYmd;
  if (!isYmd(input.startYmd) || !isYmd(endYmd)) return { ok: false, error: "INVALID_DATE" };
  if (endYmd < input.startYmd) return { ok: false, error: "END_BEFORE_START" };
  if (endYmd > addDaysYmd(input.startYmd, MAX_MISSION_DAYS - 1)) return { ok: false, error: "MISSION_TOO_LONG" };
  if (input.startYmd < addDaysYmd(input.todayYmd, -MISSION_BACKDATE_DAYS)) return { ok: false, error: "MISSION_TOO_OLD" };
  if (input.startYmd > addDaysYmd(input.todayYmd, MISSION_AHEAD_DAYS)) return { ok: false, error: "MISSION_TOO_FAR_AHEAD" };
  return { ok: true, startYmd: input.startYmd, endYmd };
}

/** True when the mission's dates include `ymd`. */
export function missionCoversDay(mission: { startYmd: string; endYmd: string | null }, ymd: string): boolean {
  return ymd >= mission.startYmd && ymd <= (mission.endYmd ?? mission.startYmd);
}

/** True when two date ranges share a day. */
export function missionRangesOverlap(a: { startYmd: string; endYmd: string }, b: { startYmd: string; endYmd: string }): boolean {
  return a.startYmd <= b.endYmd && b.startYmd <= a.endYmd;
}

/**
 * Outcome of the geofence part of a punch, given trust and the mission:
 * - mock location / other trust rejection → REJECTED,
 * - outside the geofence on an approved mission → no geofence review,
 * - otherwise the company's "outside geofence needs approval" setting applies.
 */
export function geofenceReviewRequired(input: { insideGeofence: boolean; onApprovedMission: boolean; requireApprovalOutsideGeofence: boolean }): boolean {
  if (input.insideGeofence || input.onApprovedMission) return false;
  return input.requireApprovalOutsideGeofence;
}

/** Can the requester still cancel this mission? Pending, or approved and not started yet. */
export function canCancelMission(mission: { status: string; startYmd: string }, todayYmd: string): boolean {
  if (mission.status === "PENDING") return true;
  return mission.status === "APPROVED" && mission.startYmd > todayYmd;
}

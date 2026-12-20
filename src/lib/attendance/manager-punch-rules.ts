/**
 * Rules for a punch a manager records on an employee's behalf (pure).
 * The time is "now", or a time within the last few hours; a reason is
 * required once the time is moved back from now.
 */

/** How far back a manager may record a punch. */
export const MANAGER_PUNCH_MAX_BACKDATE_MINUTES = 12 * 60;
/** Up to this many minutes before now counts as "now" (no reason needed). */
export const MANAGER_PUNCH_NOW_TOLERANCE_MINUTES = 5;

export type ManagerPunchTimeError = "TIME_IN_FUTURE" | "TIME_TOO_OLD" | "REASON_REQUIRED";

export function validateManagerPunchTime(input: { at: Date; now: Date; reason?: string | null }): { ok: true; backdatedMinutes: number } | { ok: false; error: ManagerPunchTimeError } {
  const diffMinutes = (input.now.getTime() - input.at.getTime()) / 60_000;
  if (diffMinutes < -2) return { ok: false, error: "TIME_IN_FUTURE" };
  if (diffMinutes > MANAGER_PUNCH_MAX_BACKDATE_MINUTES) return { ok: false, error: "TIME_TOO_OLD" };
  const backdatedMinutes = Math.max(0, Math.round(diffMinutes));
  if (backdatedMinutes > MANAGER_PUNCH_NOW_TOLERANCE_MINUTES && (input.reason ?? "").trim().length < 3) {
    return { ok: false, error: "REASON_REQUIRED" };
  }
  return { ok: true, backdatedMinutes };
}

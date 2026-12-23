/** Days recorded away from the plan: worked with no shift, or at another time than the shift. */
export type ShiftFlag = "NO_SHIFT" | "OUTSIDE_SHIFT";

export function shiftFlag(day: { status: string; exceptionFlags: string | null } | null | undefined): ShiftFlag | null {
  if (!day) return null;
  if (day.status === "NO_SCHEDULE") return "NO_SHIFT";
  return day.exceptionFlags?.includes("\"OUTSIDE_SHIFT\"") ? "OUTSIDE_SHIFT" : null;
}

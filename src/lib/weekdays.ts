/**
 * Weekly days off are stored as a comma-separated list of weekday codes
 * (e.g. "FRIDAY" or "FRIDAY,SATURDAY"). These helpers keep that format.
 */

/** Week order used in Egypt: Saturday first. */
export const WEEKDAY_CODES = ["SATURDAY", "SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"] as const;

export type WeekdayCode = (typeof WEEKDAY_CODES)[number];

/** Egyptian restaurants usually work Saturdays, so new shifts default to Friday only. */
export const DEFAULT_WEEKEND_DAYS = "FRIDAY";

const WEEKDAY_SET = new Set<string>(WEEKDAY_CODES);

/** Known weekday codes from a stored or submitted value, in week order, without duplicates. */
export function parseWeekendDays(raw: string | null | undefined): WeekdayCode[] {
  if (!raw) return [];
  const picked = new Set(
    raw
      .split(",")
      .map((day) => day.trim().toUpperCase())
      .filter((day) => WEEKDAY_SET.has(day)),
  );
  return WEEKDAY_CODES.filter((day) => picked.has(day));
}

/** The stored form of a set of days off (empty string when none). */
export function serializeWeekendDays(days: Iterable<string>): string {
  return parseWeekendDays([...days].join(",")).join(",");
}

/** JavaScript Date.getDay() number for each code (Sunday = 0). */
export const WEEKDAY_NUMBERS: Record<WeekdayCode, number> = {
  SUNDAY: 0,
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
};

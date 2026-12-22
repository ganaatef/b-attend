/**
 * Tenant wall-clock time helpers, built on Intl only.
 *
 * The server runs in UTC on Vercel, while tenants work in their own zone
 * (Africa/Cairo by default: UTC+2 in winter, UTC+3 in summer since 2023).
 * Nothing here reads the process time zone, so results are the same whatever
 * TZ the server uses.
 *
 * Conventions:
 * - A "ymd" is a tenant calendar date as "YYYY-MM-DD".
 * - A "day key" (Schedule.date, AttendanceDay.date, ApprovalRequest.date,
 *   leave dates) is stored as UTC midnight of the tenant's calendar date,
 *   e.g. the Cairo date 2026-12-21 is stored as 2026-12-21T00:00:00Z.
 * - Shift times (expectedStart/expectedEnd) and punches are real instants.
 */

export const DEFAULT_TENANT_TIME_ZONE = "Africa/Cairo";

/**
 * How far around a scheduled shift a punch still belongs to that shift.
 * Owner-adjustable defaults, kept in one place.
 */
export const SHIFT_WINDOW = {
  /** A clock-in up to this long before expectedStart belongs to the shift. */
  EARLY_CLOCK_IN_MINUTES: 4 * 60,
  /** A clock-out up to this long after expectedEnd belongs to the shift. */
  LATE_CLOCK_OUT_MINUTES: 6 * 60,
  /** A clock-out pairs with the employee's last open clock-in within this window. */
  OPEN_CLOCK_IN_LOOKBACK_MINUTES: 24 * 60,
  /**
   * A clock-in with no timed shift stays open this long at most. After that
   * the clock-out was forgotten: the day shows "missing clock-out" for the
   * manager, and a late clock-out can't turn it into a 24-hour shift.
   */
  UNSCHEDULED_MAX_SHIFT_MINUTES: 16 * 60,
} as const;

const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HM_RE = /^(\d{1,2}):(\d{2})(?::\d{2})?$/;

/** A valid IANA zone, or Africa/Cairo when the value is empty or unknown. */
export function resolveTimeZone(value: string | null | undefined): string {
  if (!value || typeof value !== "string") return DEFAULT_TENANT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return DEFAULT_TENANT_TIME_ZONE;
  }
}

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = partsFormatterCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatterCache.set(timeZone, f);
  }
  return f;
}

interface WallParts { year: number; month: number; day: number; hour: number; minute: number; second: number }

function wallParts(instant: Date, timeZone: string): WallParts {
  const out: Record<string, number> = {};
  for (const p of partsFormatter(timeZone).formatToParts(instant)) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour === 24 ? 0 : out.hour,
    minute: out.minute,
    second: out.second,
  };
}

/** Offset of `timeZone` from UTC at `instant`, in milliseconds (Cairo winter: +2h). */
export function zoneOffsetMs(instant: Date, timeZone: string): number {
  const p = wallParts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const truncated = Math.floor(instant.getTime() / 1000) * 1000;
  return asUtc - truncated;
}

function parseYmd(ymd: string): [number, number, number] {
  const m = YMD_RE.exec(ymd);
  if (!m) throw new Error(`Invalid date (expected YYYY-MM-DD): ${ymd}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function parseHm(hm: string): [number, number] {
  const m = HM_RE.exec(hm);
  if (!m) throw new Error(`Invalid time (expected HH:mm): ${hm}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) throw new Error(`Invalid time (expected HH:mm): ${hm}`);
  return [h, min];
}

export function isYmd(value: unknown): value is string {
  if (typeof value !== "string" || !YMD_RE.test(value)) return false;
  const [y, m, d] = parseYmd(value);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * The UTC instant at which the wall clock in `timeZone` reads `hm` on `ymd`.
 * DST-correct: the offset is read with Intl and settled against the offsets on
 * either side of the date. A time skipped by a spring-forward gap moves forward
 * by the gap (00:30 on Cairo's DST start day becomes 01:30); a time repeated by
 * a fall-back resolves to its first occurrence.
 */
export function zonedDateTime(ymd: string, hm: string, timeZone: string): Date {
  const tz = resolveTimeZone(timeZone);
  const [y, mo, d] = parseYmd(ymd);
  const [h, mi] = parseHm(hm);
  const wallAsUtc = Date.UTC(y, mo - 1, d, h, mi, 0, 0);
  const DAY = 86_400_000;
  const offsetBefore = zoneOffsetMs(new Date(wallAsUtc - DAY), tz);
  const offsetAfter = zoneOffsetMs(new Date(wallAsUtc + DAY), tz);
  const readsAsWall = (t: number) => {
    const p = wallParts(new Date(t), tz);
    return p.year === y && p.month === mo && p.day === d && p.hour === h && p.minute === mi;
  };
  const candidates = [wallAsUtc - offsetBefore, wallAsUtc - offsetAfter].filter(readsAsWall);
  if (candidates.length > 0) return new Date(Math.min(...candidates));
  // In a gap: the pre-transition offset lands just after the gap.
  return new Date(wallAsUtc - offsetBefore);
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** The tenant's calendar date ("YYYY-MM-DD") at `instant`. */
export function tenantYmd(instant: Date, timeZone: string): string {
  const p = wallParts(instant, resolveTimeZone(timeZone));
  return `${String(p.year).padStart(4, "0")}-${pad2(p.month)}-${pad2(p.day)}`;
}

/** The tenant's wall-clock time ("HH:mm") at `instant`. */
export function tenantHm(instant: Date, timeZone: string): string {
  const p = wallParts(instant, resolveTimeZone(timeZone));
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}

/** The storage key (UTC midnight) of a tenant calendar date. */
export function dayKeyFromYmd(ymd: string): Date {
  const [y, m, d] = parseYmd(ymd);
  return new Date(Date.UTC(y, m - 1, d));
}

/**
 * The tenant calendar date that a stored day key represents. Keys are UTC
 * midnight; rounding to the nearest UTC midnight also reads legacy keys that a
 * server running in Cairo wrote as local midnight (22:00Z/21:00Z the day before).
 */
export function ymdFromDayKey(key: Date): string {
  return new Date(Math.round(key.getTime() / 86_400_000) * 86_400_000).toISOString().slice(0, 10);
}

/** A stored day key normalised to exact UTC midnight. */
export function normalizeDayKey(key: Date): Date {
  return dayKeyFromYmd(ymdFromDayKey(key));
}

/** The storage key (UTC midnight of the tenant's calendar date) for `instant`. */
export function tenantDayKey(instant: Date, timeZone: string): Date {
  return dayKeyFromYmd(tenantYmd(instant, timeZone));
}

/** UTC instants of local midnight on `ymd` and of the next local midnight. */
export function tenantDayBounds(ymd: string, timeZone: string): { start: Date; end: Date } {
  return {
    start: zonedDateTime(ymd, "00:00", timeZone),
    end: zonedDateTime(addDaysYmd(ymd, 1), "00:00", timeZone),
  };
}

/** Calendar arithmetic on "YYYY-MM-DD" (no time zone involved). */
export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = parseYmd(ymd);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Day of week of a calendar date: 0 = Sunday … 6 = Saturday. */
export function weekdayOfYmd(ymd: string): number {
  return dayKeyFromYmd(ymd).getUTCDay();
}

/** First day of the month of `ymd` and the first day of the following month. */
export function monthRangeYmd(ymd: string): { start: string; endExclusive: string } {
  const [y, m] = parseYmd(ymd);
  const start = `${String(y).padStart(4, "0")}-${pad2(m)}-01`;
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { start, endExclusive: next };
}

/** Planned shift instants for a date: an end at or before the start is on the next day. */
export function shiftInstants(ymd: string, startHm: string, endHm: string, timeZone: string): { expectedStart: Date; expectedEnd: Date } {
  const [sh, sm] = parseHm(startHm);
  const [eh, em] = parseHm(endHm);
  const overnight = eh * 60 + em <= sh * 60 + sm;
  return {
    expectedStart: zonedDateTime(ymd, startHm, timeZone),
    expectedEnd: zonedDateTime(overnight ? addDaysYmd(ymd, 1) : ymd, endHm, timeZone),
  };
}

/** The window of punches that belong to a scheduled shift. */
export function shiftPunchWindow(expectedStart: Date, expectedEnd: Date): { from: Date; to: Date } {
  return {
    from: new Date(expectedStart.getTime() - SHIFT_WINDOW.EARLY_CLOCK_IN_MINUTES * 60_000),
    to: new Date(expectedEnd.getTime() + SHIFT_WINDOW.LATE_CLOCK_OUT_MINUTES * 60_000),
  };
}

/** True when `instant` falls inside a shift's punch window. */
export function isWithinShiftWindow(instant: Date, expectedStart: Date, expectedEnd: Date): boolean {
  const { from, to } = shiftPunchWindow(expectedStart, expectedEnd);
  const t = instant.getTime();
  return t >= from.getTime() && t <= to.getTime();
}

/**
 * Of the candidate schedules, the one whose punch window contains `instant`;
 * ties go to the shift whose start is nearest. Returns null when none fits.
 */
export function pickScheduleForInstant<T extends { expectedStart: Date | null; expectedEnd: Date | null }>(
  schedules: T[],
  instant: Date,
): T | null {
  let best: T | null = null;
  let bestDistance = Infinity;
  for (const s of schedules) {
    if (!s.expectedStart || !s.expectedEnd) continue;
    if (!isWithinShiftWindow(instant, s.expectedStart, s.expectedEnd)) continue;
    const distance = Math.abs(instant.getTime() - s.expectedStart.getTime());
    if (distance < bestDistance) {
      best = s;
      bestDistance = distance;
    }
  }
  return best;
}

export function formatTenantTime(instant: Date | string | number | null | undefined, timeZone: string, locale = "en-US"): string {
  if (instant === null || instant === undefined || instant === "") return "";
  const d = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(locale, { timeZone: resolveTimeZone(timeZone), hour: "2-digit", minute: "2-digit" });
}

export function formatTenantDate(
  instant: Date | string | number | null | undefined,
  timeZone: string,
  locale = "en-US",
  options: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" },
): string {
  if (instant === null || instant === undefined || instant === "") return "";
  const d = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(locale, { ...options, timeZone: resolveTimeZone(timeZone) });
}

/**
 * Format a stored day key (UTC midnight of a tenant date). Day keys are read
 * in UTC so the calendar date never shifts, whatever the tenant zone.
 */
export function formatDayKey(
  key: Date | string | null | undefined,
  locale = "en-US",
  options: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" },
): string {
  if (!key) return "";
  const d = key instanceof Date ? key : new Date(key);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(locale, { ...options, timeZone: "UTC" });
}

/**
 * The tenant's "today" at `now`: its calendar date, the day keys of today and
 * tomorrow (for Schedule/AttendanceDay `date` ranges) and the instants of
 * local midnight (for Punch `timestamp` ranges).
 */
export function tenantToday(timeZone: string, now: Date = new Date()): {
  ymd: string;
  key: Date;
  nextKey: Date;
  bounds: { start: Date; end: Date };
} {
  const ymd = tenantYmd(now, timeZone);
  return {
    ymd,
    key: dayKeyFromYmd(ymd),
    nextKey: dayKeyFromYmd(addDaysYmd(ymd, 1)),
    bounds: tenantDayBounds(ymd, timeZone),
  };
}

/**
 * Day-key bounds of a calendar month (month 1–12): `start` is the key of the
 * 1st, `end` the last millisecond before the next month's 1st, so
 * `{ gte: start, lte: end }` covers every day key of the month whatever the
 * server zone.
 */
export function monthKeyBounds(year: number, month: number): { start: Date; end: Date } {
  return {
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 1) - 1),
  };
}

/**
 * A from/to range of tenant calendar dates from optional "YYYY-MM-DD" inputs,
 * defaulting to the first of the tenant's current month through the tenant's
 * today. `fromKey`/`toKeyExclusive` bound day-key columns.
 */
export function tenantDateRange(
  fromInput: string | null | undefined,
  toInput: string | null | undefined,
  timeZone: string,
  now: Date = new Date(),
): { fromYmd: string; toYmd: string; fromKey: Date; toKeyExclusive: Date } {
  const todayYmd = tenantYmd(now, timeZone);
  const fromYmd = isYmd(fromInput) ? fromInput : monthRangeYmd(todayYmd).start;
  const toYmd = isYmd(toInput) ? toInput : todayYmd;
  return { fromYmd, toYmd, fromKey: dayKeyFromYmd(fromYmd), toKeyExclusive: dayKeyFromYmd(addDaysYmd(toYmd, 1)) };
}

/** A stored wall time ("19:24") as people read it: "٧:٢٤ م". */
export function wallTime(hm: string | null | undefined, locale: string): string {
  if (!hm || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hm)) return "—";
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC" }).format(new Date(`1970-01-01T${hm}:00Z`));
}

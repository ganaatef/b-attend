/**
 * Department-based employee code numbering — pure helpers (no DB access).
 *
 * A company can give each department a numbering range, so every employee
 * is registered under their department's number series:
 *
 *   Kitchen   start 100            -> 100, 101, 102, ...
 *   Service   start 200, end 299   -> 200, 201, ... 299
 *   Drivers   prefix "DRV", 500    -> DRV-500, DRV-501, ...
 *
 * Code format (documented here, used everywhere):
 *   - no prefix:  the plain number, no padding           e.g. "500"
 *   - prefix:     PREFIX + "-" + number, no padding      e.g. "DRV-500"
 *   The prefix is the department's `code`, upper-cased, 1-8 English letters
 *   or digits. The dash keeps codes unambiguous when a prefix ends in a
 *   digit ("B2-500" vs "B25-00").
 *
 * Range end:
 *   - An explicit `employeeCodeEnd` is the last number of the range.
 *   - With no explicit end, the range ends just before the next department
 *     (same prefix) whose range starts higher, so "Kitchen from 100" and
 *     "Service from 200" mean Kitchen is 100-199. With no such department
 *     the range is open-ended (up to MAX_EMPLOYEE_NUMBER).
 *
 * Allocation never returns a code that is already used anywhere in the
 * company (compared case-insensitively), whichever department used it.
 * Numbers are issued upward from the department's cursor
 * (`nextEmployeeNumber`), so a code is not re-issued after its employee is
 * removed; only when the top of the range is reached are free gaps below
 * the cursor offered.
 */

/** Largest number we issue; keeps codes well inside a Postgres INTEGER. */
export const MAX_EMPLOYEE_NUMBER = 99_999_999;
export const MAX_PREFIX_LENGTH = 8;

const PREFIX_RE = /^[A-Z0-9]{1,8}$/;

export interface DepartmentCodeRange {
  /** Department id (used to tell departments apart in conflict checks). */
  id: string;
  /** Department `code`, used as the prefix. null/"" means plain numbers. */
  prefix: string | null;
  /** First number of the range. null means the department has no range. */
  start: number | null;
  /** Optional explicit last number of the range. */
  end: number | null;
  /** Next number to try (cursor). null means start from `start`. */
  next?: number | null;
}

/** Upper-cases and trims a prefix; empty input becomes null. */
export function normalizeCodePrefix(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim().toUpperCase();
  return value === "" ? null : value;
}

export function isValidCodePrefix(prefix: string | null): boolean {
  return prefix === null || PREFIX_RE.test(prefix);
}

export function formatEmployeeCode(prefix: string | null, number: number): string {
  const p = normalizeCodePrefix(prefix);
  return p ? `${p}-${number}` : String(number);
}

function samePrefix(a: string | null, b: string | null) {
  return normalizeCodePrefix(a) === normalizeCodePrefix(b);
}

/**
 * The last number of a department's range, taking the implicit end (the
 * next higher start with the same prefix) into account.
 */
export function effectiveRangeEnd(dept: DepartmentCodeRange, all: DepartmentCodeRange[]): number | null {
  if (dept.start === null) return null;
  if (dept.end !== null) return dept.end;
  let end = MAX_EMPLOYEE_NUMBER;
  for (const other of all) {
    if (other.id === dept.id || other.start === null) continue;
    if (!samePrefix(other.prefix, dept.prefix)) continue;
    if (other.start > dept.start && other.start - 1 < end) end = other.start - 1;
  }
  return end;
}

export interface NextCodeResult {
  code: string;
  number: number;
}

/**
 * Returns the next free code for `dept`, or null when the department has no
 * range or every number in its range is already used in the company.
 *
 * @param dept       the department to allocate in
 * @param all        every department of the company (for implicit ends)
 * @param usedCodes  every employee code already used in the company
 */
export function nextEmployeeCode(
  dept: DepartmentCodeRange,
  all: DepartmentCodeRange[],
  usedCodes: Iterable<string>,
): NextCodeResult | null {
  if (dept.start === null) return null;
  const end = effectiveRangeEnd(dept, all);
  if (end === null || end < dept.start) return null;
  const used = new Set<string>();
  for (const c of usedCodes) used.add(c.trim().toUpperCase());

  const cursor = dept.next != null && dept.next > dept.start ? dept.next : dept.start;
  const tryRange = (from: number, to: number): NextCodeResult | null => {
    for (let n = from; n <= to; n++) {
      const code = formatEmployeeCode(dept.prefix, n);
      if (!used.has(code)) return { code, number: n };
    }
    return null;
  };
  // Upward from the cursor first, then any gap below it.
  return tryRange(cursor, end) ?? (cursor > dept.start ? tryRange(dept.start, Math.min(cursor - 1, end)) : null);
}

export type RangeSettingsError =
  | "INVALID_PREFIX"
  | "INVALID_START"
  | "INVALID_END"
  | "END_BEFORE_START"
  | "END_WITHOUT_START";

export interface RangeSettings {
  prefix: string | null;
  start: number | null;
  end: number | null;
}

function parseOptionalInt(raw: unknown): number | null | "invalid" {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (s === "") return null;
  if (!/^\d+$/.test(s)) return "invalid";
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n < 1 || n > MAX_EMPLOYEE_NUMBER) return "invalid";
  return n;
}

/** Validates the code/range fields of a department form. */
export function parseRangeSettings(input: {
  code?: unknown;
  start?: unknown;
  end?: unknown;
}): { ok: true; value: RangeSettings } | { ok: false; error: RangeSettingsError } {
  const prefix = normalizeCodePrefix(input.code == null ? null : String(input.code));
  if (!isValidCodePrefix(prefix)) return { ok: false, error: "INVALID_PREFIX" };
  const start = parseOptionalInt(input.start);
  if (start === "invalid") return { ok: false, error: "INVALID_START" };
  const end = parseOptionalInt(input.end);
  if (end === "invalid") return { ok: false, error: "INVALID_END" };
  if (end !== null && start === null) return { ok: false, error: "END_WITHOUT_START" };
  if (end !== null && start !== null && end < start) return { ok: false, error: "END_BEFORE_START" };
  return { ok: true, value: { prefix, start, end } };
}

/** The highest number a department has issued so far, from its cursor. */
function issuedUpTo(dept: DepartmentCodeRange): number | null {
  return dept.next != null && dept.start !== null && dept.next > dept.start ? dept.next - 1 : null;
}

/**
 * Returns the first other department whose range would produce the same
 * codes as `candidate` (same prefix and overlapping numbers), or that has
 * already issued numbers inside the candidate's range, or null.
 * Implicit ends are worked out with the candidate in place.
 */
export function findRangeConflict(
  candidate: DepartmentCodeRange,
  others: DepartmentCodeRange[],
): DepartmentCodeRange | null {
  if (candidate.start === null) return null;
  const all = [...others.filter((o) => o.id !== candidate.id), candidate];
  const candEnd = effectiveRangeEnd(candidate, all) ?? candidate.start;
  for (const other of all) {
    if (other.id === candidate.id || other.start === null) continue;
    if (!samePrefix(other.prefix, candidate.prefix)) continue;
    if (other.start === candidate.start) return other;
    const otherEnd = effectiveRangeEnd(other, all) ?? other.start;
    if (other.start <= candEnd && candidate.start <= otherEnd) return other;
    // A lower department has already issued numbers past this start
    // (its cursor), so the new range would cut into codes it handed out.
    if (issuedUpTo(other) !== null && other.start < candidate.start && issuedUpTo(other)! >= candidate.start) return other;
    if (issuedUpTo(candidate) !== null && candidate.start < other.start && issuedUpTo(candidate)! >= other.start) return other;
  }
  return null;
}

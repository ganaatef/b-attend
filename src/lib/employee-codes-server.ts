/**
 * Database side of department-based employee code numbering.
 * Format and rules live in ./employee-codes.ts (pure, unit-tested).
 * Every query here is scoped by companyId.
 */
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  findRangeConflict,
  nextEmployeeCode,
  normalizeCodePrefix,
  parseRangeSettings,
  type DepartmentCodeRange,
  type RangeSettingsError,
} from "@/lib/employee-codes";

type Tx = Prisma.TransactionClient;

const rangeSelect = { id: true, code: true, employeeCodeStart: true, employeeCodeEnd: true, nextEmployeeNumber: true } as const;

type RangeRow = { id: string; code: string | null; employeeCodeStart: number | null; employeeCodeEnd: number | null; nextEmployeeNumber: number | null };

export function toCodeRange(d: RangeRow): DepartmentCodeRange {
  return { id: d.id, prefix: d.code, start: d.employeeCodeStart, end: d.employeeCodeEnd, next: d.nextEmployeeNumber };
}

async function loadRanges(client: Tx | typeof db, companyId: string) {
  const rows = await client.department.findMany({
    where: { companyId, employeeCodeStart: { not: null } },
    select: rangeSelect,
  });
  return rows.map(toCodeRange);
}

async function loadUsedCodes(client: Tx | typeof db, companyId: string) {
  // Includes soft-deleted employees: their codes stay taken (unique index).
  const rows = await client.employee.findMany({ where: { companyId }, select: { employeeCode: true } });
  return rows.map((r) => r.employeeCode);
}

/**
 * The next code each numbered department would issue now, for pre-filling
 * the employee form. A department whose range is full maps to null;
 * departments without a range are left out.
 */
export async function suggestEmployeeCodes(companyId: string): Promise<Record<string, string | null>> {
  const [ranges, used] = await Promise.all([loadRanges(db, companyId), loadUsedCodes(db, companyId)]);
  const out: Record<string, string | null> = {};
  for (const r of ranges) out[r.id] = nextEmployeeCode(r, ranges, used)?.code ?? null;
  return out;
}

export class EmployeeCodeRangeFullError extends Error {
  constructor() {
    super("EMPLOYEE_CODE_RANGE_FULL");
  }
}

/**
 * Allocates the next code of a department inside a transaction. The
 * department row is locked (SELECT ... FOR UPDATE) so two employees saved at
 * the same time in the same department queue up instead of picking the same
 * number; the unique index on (companyId, employeeCode) is the final guard.
 * Advances the department's cursor. Returns null when the department has
 * no range.
 */
export async function allocateEmployeeCode(tx: Tx, companyId: string, departmentId: string) {
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Department" WHERE "id" = ${departmentId} AND "companyId" = ${companyId} FOR UPDATE`;
  if (locked.length === 0) return null;
  const ranges = await loadRanges(tx, companyId);
  const dept = ranges.find((r) => r.id === departmentId);
  if (!dept) return null;
  const used = await loadUsedCodes(tx, companyId);
  const next = nextEmployeeCode(dept, ranges, used);
  if (!next) throw new EmployeeCodeRangeFullError();
  await tx.department.updateMany({
    where: { id: departmentId, companyId },
    data: { nextEmployeeNumber: next.number + 1 },
  });
  return next;
}

/** Another department of the company whose numbering clashes, or null. */
export async function findDepartmentRangeConflict(companyId: string, candidate: DepartmentCodeRange) {
  if (candidate.start === null) return null;
  const rows = await db.department.findMany({
    where: { companyId, employeeCodeStart: { not: null }, NOT: { id: candidate.id } },
    select: { ...rangeSelect, name: true },
  });
  const conflict = findRangeConflict(candidate, rows.map(toCodeRange));
  return conflict ? rows.find((r) => r.id === conflict.id) ?? null : null;
}

export function isUniqueViolation(e: unknown) {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

const RANGE_ERROR_MESSAGES: Record<RangeSettingsError | "RANGE_CONFLICT", string> = {
  INVALID_PREFIX: "The code prefix may only contain English letters and digits (up to 8).",
  INVALID_START: "The first number must be a whole number of 1 or more.",
  INVALID_END: "The last number must be a whole number of 1 or more.",
  END_BEFORE_START: "The last number must not be lower than the first number.",
  END_WITHOUT_START: "Set the first number before the last number.",
  RANGE_CONFLICT: "These numbers overlap with another department's numbering.",
};

export type DepartmentCodeFormResult =
  | {
      ok: true;
      data: { code: string | null; employeeCodeStart: number | null; employeeCodeEnd: number | null; nextEmployeeNumber?: number | null };
    }
  | { ok: false; errorCode: RangeSettingsError | "RANGE_CONFLICT"; error: string; conflictName?: string };

/**
 * Reads and validates the numbering fields (code, employeeCodeStart,
 * employeeCodeEnd) of a department create/edit form, and checks them
 * against the company's other departments. `existing` is the department
 * being edited (null when creating). The cursor is reset whenever the
 * prefix or the first number changes, since that starts a new series.
 */
export async function readDepartmentCodeForm(
  companyId: string,
  formData: FormData,
  existing: RangeRow | null,
): Promise<DepartmentCodeFormResult> {
  const parsed = parseRangeSettings({
    code: formData.get("code"),
    start: formData.get("employeeCodeStart"),
    end: formData.get("employeeCodeEnd"),
  });
  if (!parsed.ok) return { ok: false, errorCode: parsed.error, error: RANGE_ERROR_MESSAGES[parsed.error] };
  const { prefix, start, end } = parsed.value;
  const seriesChanged = !existing
    || existing.employeeCodeStart !== start
    || normalizeCodePrefix(existing.code) !== prefix;
  const cursor = seriesChanged ? null : existing!.nextEmployeeNumber;
  const conflict = await findDepartmentRangeConflict(companyId, {
    id: existing?.id ?? "",
    prefix,
    start,
    end,
    next: cursor,
  });
  if (conflict) {
    return { ok: false, errorCode: "RANGE_CONFLICT", error: `${RANGE_ERROR_MESSAGES.RANGE_CONFLICT} (${conflict.name})`, conflictName: conflict.name };
  }
  const data: { code: string | null; employeeCodeStart: number | null; employeeCodeEnd: number | null; nextEmployeeNumber?: number | null } = {
    code: prefix,
    employeeCodeStart: start,
    employeeCodeEnd: end,
  };
  if (seriesChanged) data.nextEmployeeNumber = null;
  return { ok: true, data };
}

export { rangeSelect as departmentRangeSelect };

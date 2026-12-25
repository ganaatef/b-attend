import type { Prisma } from "@prisma/client";
import type { PermissionAccessScopes } from "@/lib/auth/authorization";
import { isYmd, tenantDayBounds } from "@/lib/time/tenant-time";
import { INBOX_KINDS, type InboxDecision } from "./inbox-batch";

export type InboxCursor = { createdAt: string; id: string; kind: InboxDecision["kind"] };
export type InboxFilter = { kind?: InboxDecision["kind"]; query?: string; from?: Date; until?: Date; after?: InboxCursor; limit?: number };
export const INBOX_PAGE_SIZE = 40;
export function readInboxCursor(value?: string): InboxCursor | undefined {
  if (!value || value.length > 600) return;
  try {
    const v = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (typeof v.createdAt !== "string" || typeof v.id !== "string" || v.id.length > 100 || !v.id || !INBOX_KINDS.includes(v.kind)) return;
    if (new Date(v.createdAt).toISOString() !== v.createdAt) return;
    return v;
  } catch { return; }
}
export const writeInboxCursor = (value: InboxCursor) => Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
export const compareInboxRows = (a: InboxCursor, b: InboxCursor) =>
  a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || a.kind.localeCompare(b.kind);

export function inboxDateWindow(month: string, date: string, zone: string): { from?: Date; until?: Date } {
  if (isYmd(date)) {
    const { start, end } = tenantDayBounds(date, zone);
    return { from: start, until: end };
  }
  if (!/^\d{4}-\d{2}$/.test(month) || !isYmd(month + "-01")) return {};
  const [y, m] = month.split("-").map(Number);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { from: tenantDayBounds(month + "-01", zone).start, until: tenantDayBounds(next, zone).start };
}

export function inboxDateWhere(filter: InboxFilter, kind: InboxDecision["kind"]) {
  const createdAt = { ...(filter.from ? { gte: filter.from } : {}), ...(filter.until ? { lt: filter.until } : {}) };
  const a = filter.after;
  if (!a) return { createdAt };
  const instant = new Date(a.createdAt);
  // Different tables may contain the same ID at the same time; include kind as final tie-breaker.
  return { createdAt, OR: [{ createdAt: { gt: instant } }, { createdAt: instant, id: kind.localeCompare(a.kind) > 0 ? { gte: a.id } : { gt: a.id } }] };
}
export function inboxEmployeeSearch(query: string | undefined): Prisma.EmployeeWhereInput {
  const q = query?.trim().slice(0, 80);
  if (!q) return {};
  const contains = q.replace(/[\\%_]/g, ch => "\\" + ch);
  return { OR: [{ fullName: { contains, mode: "insensitive" } }, { arabicName: { contains, mode: "insensitive" } }, { employeeCode: { contains, mode: "insensitive" } }] };
}

function recordedBranch(scope: PermissionAccessScopes): Prisma.ApprovalRequestWhereInput {
  return { OR: [{ branchId: { in: scope.branchIds } }, { branchId: null, employee: { branchId: { in: scope.branchIds } } }] };
}
function outsideRecordedBranch(scope: PermissionAccessScopes): Prisma.ApprovalRequestWhereInput {
  return { OR: [{ branchId: { notIn: scope.branchIds, not: null } }, { branchId: null, employee: { OR: [{ branchId: null }, { branchId: { notIn: scope.branchIds } }] } }] };
}
/** The decision uses the historical branch, with a current-branch fallback ONLY when no branch was recorded. */
export function inboxApprovalScope(scope: PermissionAccessScopes, level?: "HR" | "BRANCH" | "DEPARTMENT"): Prisma.ApprovalRequestWhereInput {
  if (scope.tenant) return {};
  if (level === "HR") return { id: { in: [] } };
  const allowed: Prisma.ApprovalRequestWhereInput[] = [];
  if ((!level || level === "BRANCH") && scope.branchIds.length) allowed.push(recordedBranch(scope));
  if ((!level || level === "DEPARTMENT") && scope.departmentIds.length) allowed.push({ employee: { departmentId: { in: scope.departmentIds } } });
  if (scope.divisionIds?.length) allowed.push({ employee: { divisionId: { in: scope.divisionIds } } });
  if (scope.employeeIds?.length) {
    // Overtime's reporting-line fallback applies only when neither other kind of place matches.
    allowed.push({ AND: [{ employeeId: { in: scope.employeeIds } }, ...(level ? [
      ...(scope.branchIds.length ? [outsideRecordedBranch(scope)] : []),
      ...(scope.departmentIds.length ? [{ employee: { OR: [{ departmentId: null }, { departmentId: { notIn: scope.departmentIds } }] } }] : []),
    ] : [])] });
  }
  return allowed.length ? { OR: allowed, ...(scope.superiorIds?.length ? { NOT: { employeeId: { in: scope.superiorIds } } } : {}) } : { id: { in: [] } };
}

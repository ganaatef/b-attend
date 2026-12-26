import type { Prisma } from "@prisma/client";
import type { PermissionAccessScopes } from "@/lib/auth/authorization";
import { hasTeamAccess } from "@/lib/auth/employee-directory-scope";

/** Match the permission actually required to decide the legacy request. */
export function legacyApprovalPermission(type: string) {
  return type === "LEAVE_REQUEST" ? "leave.approve" as const : "attendance.approve" as const;
}

function scopedRequests(scope: PermissionAccessScopes): Prisma.ApprovalRequestWhereInput {
  if (scope.tenant) return {};
  const related: Prisma.ApprovalRequestWhereInput[] = [];
  if (scope.branchIds.length) {
    // Decisions use the request's recorded branch, falling back to the employee's current one.
    related.push({ branchId: { in: scope.branchIds } }, { branchId: null, employee: { branchId: { in: scope.branchIds } } });
  }
  if (scope.departmentIds.length) related.push({ employee: { departmentId: { in: scope.departmentIds } } });
  if (scope.divisionIds?.length) related.push({ employee: { divisionId: { in: scope.divisionIds } } });
  if (scope.employeeIds?.length) related.push({ employeeId: { in: scope.employeeIds } });
  return { OR: related, ...(scope.superiorIds?.length ? { NOT: { employeeId: { in: scope.superiorIds } } } : {}) };
}

export function legacyApprovalWhere(companyId: string, attendance: PermissionAccessScopes, leave: PermissionAccessScopes): Prisma.ApprovalRequestWhereInput {
  const visible: Prisma.ApprovalRequestWhereInput[] = [];
  if (hasTeamAccess(attendance)) visible.push({ AND: [{ type: { not: "LEAVE_REQUEST" } }, scopedRequests(attendance)] });
  if (hasTeamAccess(leave)) visible.push({ AND: [{ type: "LEAVE_REQUEST" }, scopedRequests(leave)] });
  // Prisma may ignore an empty OR inside an AND; use an explicit empty ID set.
  return visible.length ? { companyId, OR: visible } : { companyId, id: { in: [] } };
}

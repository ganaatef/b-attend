/**
 * Scope check for acting on another employee's attendance (approve a mission,
 * record a punch on their behalf): attendance.approve in the employee's
 * branch/department scope. While a branch manager still runs on the legacy
 * role (no IAM assignments yet), they are limited to the branches they manage.
 */

import { evaluatePermission } from "@/lib/auth/authorization";
import { getManagedBranchIds } from "@/lib/hr/permissions";

export async function canApproveAttendanceFor(input: {
  companyId: string;
  userId: string;
  legacyRole: string;
  employee: { id: string; branchId: string | null; departmentId: string | null; userId: string | null; divisionId?: string | null };
}): Promise<boolean> {
  const decision = await evaluatePermission({
    companyId: input.companyId,
    userId: input.userId,
    legacyRole: input.legacyRole,
    permission: "attendance.approve",
    scope: { branchId: input.employee.branchId, departmentId: input.employee.departmentId, targetEmployeeId: input.employee.id, targetUserId: input.employee.userId, divisionId: input.employee.divisionId },
  });
  if (!decision.allowed) return false;
  if (decision.source === "legacy" && input.legacyRole === "BRANCH_MANAGER") {
    if (!input.employee.branchId) return false;
    const managed = await getManagedBranchIds(input.userId, input.companyId);
    return managed.includes(input.employee.branchId);
  }
  return true;
}

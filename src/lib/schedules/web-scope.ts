import type { Prisma } from "@prisma/client";
import type { PermissionAccessScopes } from "@/lib/auth/authorization";
import { scopeReaches } from "@/lib/auth/employee-directory-scope";

/** Branch grants follow the recorded schedule branch; department/direct grants follow employee scope. */
export function scheduleScopeWhere(companyId: string, scope: PermissionAccessScopes): Prisma.ScheduleWhereInput {
  const base = { companyId, employee: { companyId } };
  if (scope.tenant) return base;
  return { ...base, AND: [
    { OR: [
      { branchId: { in: scope.branchIds } },
      { branchId: null, employee: { branchId: { in: scope.branchIds } } },
      { employee: { departmentId: { in: scope.departmentIds } } },
      { employee: { divisionId: { in: scope.divisionIds ?? [] } } },
      { employeeId: { in: scope.employeeIds ?? [] } },
    ] },
    ...(scope.superiorIds?.length ? [{ employeeId: { notIn: scope.superiorIds } }] : []),
  ] };
}

export function scheduleInScope(scope: PermissionAccessScopes, employee: Parameters<typeof scopeReaches>[1], branchId: string | null) {
  return scopeReaches(scope, { ...employee, branchId: branchId ?? employee.branchId });
}

/** Never serialize entire employee records, branch addresses or policy internals to these pickers. */
export const scheduleEmployeeSelect = { id: true, fullName: true, employeeCode: true, branchId: true } as const;
export const scheduleBranchSelect = { id: true, name: true } as const;
export const schedulePolicySelect = { id: true, name: true, startTime: true, endTime: true, weekendDays: true } as const;

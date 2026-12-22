import { db } from "@/lib/db";
import { suggestEmployeeCodes } from "@/lib/employee-codes-server";
import type { PermissionAccessScopes } from "@/lib/auth/authorization";

export async function loadEmployeeFormData(companyId: string, scopes: PermissionAccessScopes) {
  // A branch grant permits all departments in that branch; a department grant
  // permits that department across the company's branches. The action checks
  // the chosen branch/department pair again before creating the record.
  const allBranches = scopes.tenant || scopes.departmentIds.length > 0;
  const allDepartments = scopes.tenant || scopes.branchIds.length > 0;
  const [branches, departments, policies, codes, divisions] = await Promise.all([
    db.branch.findMany({ where: { companyId, deletedAt: null, ...(allBranches ? {} : { id: { in: scopes.branchIds } }) } }),
    db.department.findMany({ where: { companyId, ...(allDepartments ? {} : { id: { in: scopes.departmentIds } }) } }),
    db.shiftPolicy.findMany({ where: { companyId } }),
    suggestEmployeeCodes(companyId),
    db.division.findMany({ where: { companyId, active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const nextCodes = Object.fromEntries(departments.filter(({ id }) => id in codes).map(({ id }) => [id, codes[id]]));
  return { branches, departments, policies, nextCodes, divisions };
}

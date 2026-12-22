/**
 * Directorates (إدارات): a level the company defines above departments
 * (Production, Fleet, Warehouses…). A directorate can hold departments, run in
 * several branches, and has one manager. An employee belongs to a directorate
 * directly or through their department; when the department sits in a
 * directorate, the employee's directorate always follows it.
 */
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export type DivisionError = "NAME_REQUIRED" | "NAME_TAKEN" | "NOT_FOUND" | "MANAGER_NOT_FOUND" | "BRANCH_NOT_FOUND" | "DEPARTMENT_NOT_FOUND" | "EMPLOYEE_NOT_FOUND" | "IN_DEPARTMENT_OF_DIVISION";
export type DivisionResult<T = { id: string }> = ({ ok: true } & T) | { ok: false; error: DivisionError; detail?: string };

const clean = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export async function createDivision(companyId: string, input: { name: unknown; code?: unknown; description?: unknown }): Promise<DivisionResult> {
  const name = clean(input.name, 120);
  if (!name) return { ok: false, error: "NAME_REQUIRED" };
  if (await db.division.findFirst({ where: { companyId, name }, select: { id: true } })) return { ok: false, error: "NAME_TAKEN" };
  const division = await db.division.create({ data: { companyId, name, code: clean(input.code, 20) || null, description: clean(input.description, 500) || null }, select: { id: true } });
  return { ok: true, id: division.id };
}

export interface DivisionUpdate {
  name?: unknown;
  code?: unknown;
  description?: unknown;
  /** Empty string or null clears the manager. */
  managerUserId?: unknown;
  branchIds?: string[];
  departmentIds?: string[];
  active?: boolean;
}

/**
 * Updates a directorate. Departments moved in bring their employees with them;
 * departments taken out take their employees out too.
 */
export async function updateDivision(companyId: string, divisionId: string, input: DivisionUpdate): Promise<DivisionResult<{ id: string; before: unknown; after: unknown }>> {
  const division = await db.division.findFirst({ where: { id: divisionId, companyId }, include: { branches: true, departments: { select: { id: true } } } });
  if (!division) return { ok: false, error: "NOT_FOUND" };
  const data: Prisma.DivisionUpdateInput = {};
  if (input.name !== undefined) {
    const name = clean(input.name, 120);
    if (!name) return { ok: false, error: "NAME_REQUIRED" };
    if (name !== division.name && (await db.division.findFirst({ where: { companyId, name, id: { not: divisionId } }, select: { id: true } }))) return { ok: false, error: "NAME_TAKEN" };
    data.name = name;
  }
  if (input.code !== undefined) data.code = clean(input.code, 20) || null;
  if (input.description !== undefined) data.description = clean(input.description, 500) || null;
  if (input.active !== undefined) data.active = input.active;
  if (input.managerUserId !== undefined) {
    const managerUserId = clean(input.managerUserId, 64) || null;
    if (managerUserId && !(await db.user.findFirst({ where: { id: managerUserId, companyId, status: "ACTIVE", deletedAt: null }, select: { id: true } }))) return { ok: false, error: "MANAGER_NOT_FOUND" };
    data.managerUserId = managerUserId;
  }
  const branchIds = input.branchIds ? [...new Set(input.branchIds)] : null;
  if (branchIds && (await db.branch.count({ where: { id: { in: branchIds }, companyId, deletedAt: null } })) !== branchIds.length) return { ok: false, error: "BRANCH_NOT_FOUND" };
  const departmentIds = input.departmentIds ? [...new Set(input.departmentIds)] : null;
  if (departmentIds && (await db.department.count({ where: { id: { in: departmentIds }, companyId } })) !== departmentIds.length) return { ok: false, error: "DEPARTMENT_NOT_FOUND" };

  await db.$transaction(async (tx) => {
    await tx.division.update({ where: { id: divisionId }, data });
    if (branchIds) {
      await tx.divisionBranch.deleteMany({ where: { divisionId, branchId: { notIn: branchIds } } });
      await tx.divisionBranch.createMany({ data: branchIds.map((branchId) => ({ companyId, divisionId, branchId })), skipDuplicates: true });
    }
    if (departmentIds) {
      const removed = division.departments.map((d) => d.id).filter((id) => !departmentIds.includes(id));
      if (removed.length) {
        await tx.department.updateMany({ where: { id: { in: removed }, companyId }, data: { divisionId: null } });
        await tx.employee.updateMany({ where: { companyId, departmentId: { in: removed }, divisionId }, data: { divisionId: null } });
      }
      if (departmentIds.length) {
        await tx.department.updateMany({ where: { id: { in: departmentIds }, companyId }, data: { divisionId } });
        await tx.employee.updateMany({ where: { companyId, departmentId: { in: departmentIds } }, data: { divisionId } });
      }
    }
  });
  return {
    ok: true,
    id: divisionId,
    before: { name: division.name, managerUserId: division.managerUserId, branchIds: division.branches.map((b) => b.branchId), departmentIds: division.departments.map((d) => d.id), active: division.active },
    after: { ...data, ...(branchIds ? { branchIds } : {}), ...(departmentIds ? { departmentIds } : {}) },
  };
}

/** Adds or removes employees directly (those whose department sits in another directorate cannot be moved). */
export async function setDivisionMembers(companyId: string, divisionId: string, add: string[], remove: string[]): Promise<DivisionResult<{ id: string; added: number; removed: number }>> {
  const division = await db.division.findFirst({ where: { id: divisionId, companyId }, select: { id: true } });
  if (!division) return { ok: false, error: "NOT_FOUND" };
  const ids = [...new Set([...add, ...remove])];
  const employees = await db.employee.findMany({ where: { id: { in: ids }, companyId, deletedAt: null }, select: { id: true, fullName: true, divisionId: true, department: { select: { divisionId: true } } } });
  if (employees.length !== ids.length) return { ok: false, error: "EMPLOYEE_NOT_FOUND" };
  // An employee whose department sits in a directorate follows that department.
  const locked = employees.find((e) => e.department?.divisionId && ((add.includes(e.id) && e.department.divisionId !== divisionId) || (remove.includes(e.id) && e.department.divisionId === divisionId)));
  if (locked) return { ok: false, error: "IN_DEPARTMENT_OF_DIVISION", detail: locked.fullName };
  const [added, removed] = await db.$transaction([
    db.employee.updateMany({ where: { id: { in: add }, companyId }, data: { divisionId } }),
    db.employee.updateMany({ where: { id: { in: remove }, companyId, divisionId }, data: { divisionId: null } }),
  ]);
  return { ok: true, id: divisionId, added: added.count, removed: removed.count };
}

/** Deletes an empty directorate; one with people or departments is switched off instead. */
export async function deleteDivision(companyId: string, divisionId: string): Promise<DivisionResult<{ id: string; deactivated: boolean }>> {
  const division = await db.division.findFirst({ where: { id: divisionId, companyId }, include: { _count: { select: { employees: true, departments: true } } } });
  if (!division) return { ok: false, error: "NOT_FOUND" };
  if (division._count.employees > 0 || division._count.departments > 0) {
    await db.division.update({ where: { id: divisionId }, data: { active: false, managerUserId: null } });
    return { ok: true, id: divisionId, deactivated: true };
  }
  await db.division.delete({ where: { id: divisionId } });
  return { ok: true, id: divisionId, deactivated: false };
}

/** The directorate an employee belongs to, given their department (department wins). */
export async function divisionForEmployee(companyId: string, departmentId: string | null | undefined, requested: string | null | undefined): Promise<string | null> {
  if (departmentId) {
    const department = await db.department.findFirst({ where: { id: departmentId, companyId }, select: { divisionId: true } });
    if (department?.divisionId) return department.divisionId;
  }
  if (!requested) return null;
  const division = await db.division.findFirst({ where: { id: requested, companyId, active: true }, select: { id: true } });
  return division?.id ?? null;
}

/** True when the user manages at least one active directorate. */
export async function managesDivision(companyId: string, userId: string) {
  return (await db.division.count({ where: { companyId, managerUserId: userId, active: true } })) > 0;
}

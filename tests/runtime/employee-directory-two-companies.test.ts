import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { employeeDirectoryWhere, hasEmployeeCreationScope } from "@/lib/auth/employee-directory-scope";

// Two test companies. Company A has two branches and an owner, HR, a branch
// manager and an employee; company B has one employee. Each role may see only
// the employees its scope allows, and never another company's.
const db = new PrismaClient();
const HASH = "$2b$10$scopefixturehashnotusedforlogin000000000000000000000000";
const ids: Record<string, string> = {};
const tenants: string[] = [];

async function tenant(name: string, unique: string) {
  const t = await db.tenant.create({
    data: { name, slug: `${name.toLowerCase().replaceAll(" ", "-")}-${unique}`, ownerEmail: `o-${unique}@${name.length}.test`, ownerName: "Owner", ownerPhone: "+201000000098", status: "ACTIVE" },
  });
  tenants.push(t.id);
  return t.id;
}
async function user(companyId: string, key: string, role: "COMPANY_OWNER" | "HR_ADMIN" | "BRANCH_MANAGER" | "EMPLOYEE", unique: string) {
  const u = await db.user.create({ data: { companyId, email: `${key}-${unique}@dir.test`, passwordHash: HASH, name: key, role, status: "ACTIVE" } });
  ids[key] = u.id;
  return u.id;
}
async function employee(companyId: string, key: string, branchId: string, unique: string, userId?: string) {
  const e = await db.employee.create({
    data: { companyId, branchId, fullName: `TEST ${key}`, employeeCode: `${key}-${unique}`.slice(0, 30), status: "ACTIVE", ...(userId ? { userId } : {}) },
  });
  ids[key] = e.id;
}
async function visible(companyId: string, userKey: string, legacyRole: string) {
  const scopes = await getPermissionAccessScopes({ companyId, userId: ids[userKey], legacyRole, permission: "employees.view" });
  const where = employeeDirectoryWhere(companyId, ids[userKey], scopes);
  if (!where) return null;
  const rows = await db.employee.findMany({ where, select: { id: true } });
  return rows.map((r) => r.id).sort();
}

beforeAll(async () => {
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const a = await tenant("Dir Company A", unique);
  const b = await tenant("Dir Company B", unique);
  ids.a = a;
  ids.b = b;
  await user(a, "owner", "COMPANY_OWNER", unique);
  await user(a, "hr", "HR_ADMIN", unique);
  await user(a, "manager", "BRANCH_MANAGER", unique);
  await user(a, "staff", "EMPLOYEE", unique);
  await user(b, "ownerB", "COMPANY_OWNER", unique);
  const a1 = await db.branch.create({ data: { companyId: a, name: "A1", code: `A1-${unique}`, status: "ACTIVE", managerId: ids.manager } });
  const a2 = await db.branch.create({ data: { companyId: a, name: "A2", code: `A2-${unique}`, status: "ACTIVE" } });
  const b1 = await db.branch.create({ data: { companyId: b, name: "B1", code: `B1-${unique}`, status: "ACTIVE" } });
  ids.a1 = a1.id;
  await employee(a, "eA1", a1.id, unique);
  await employee(a, "eStaff", a1.id, unique, ids.staff);
  await employee(a, "eA2", a2.id, unique);
  await employee(b, "eB1", b1.id, unique);
});

afterAll(async () => {
  for (const companyId of tenants) {
    await db.userRoleAssignment.deleteMany({ where: { companyId } });
    await db.tenantRolePermission.deleteMany({ where: { companyId } });
    await db.tenantRole.deleteMany({ where: { companyId } });
    await db.employee.deleteMany({ where: { companyId } });
    await db.branch.deleteMany({ where: { companyId } });
    await db.user.deleteMany({ where: { companyId } });
    await db.tenant.delete({ where: { id: companyId } });
  }
  await db.$disconnect();
});

describe("employee directory across two companies", () => {
  it("the owner and HR see every employee of their own company only", async () => {
    const all = [ids.eA1, ids.eStaff, ids.eA2].sort();
    expect(await visible(ids.a, "owner", "COMPANY_OWNER")).toEqual(all);
    expect(await visible(ids.a, "hr", "HR_ADMIN")).toEqual(all);
    expect(await visible(ids.b, "ownerB", "COMPANY_OWNER")).toEqual([ids.eB1]);
  });

  it("a branch manager sees only the branch they manage and cannot add employees", async () => {
    expect(await visible(ids.a, "manager", "BRANCH_MANAGER")).toEqual([ids.eA1, ids.eStaff].sort());
    const create = await getPermissionAccessScopes({ companyId: ids.a, userId: ids.manager, legacyRole: "BRANCH_MANAGER", permission: "employees.create" });
    expect(hasEmployeeCreationScope(create)).toBe(false);
  });

  it("an employee has no employee directory", async () => {
    expect(await visible(ids.a, "staff", "EMPLOYEE")).toBeNull();
  });

  it("a revoked branch grant removes access instead of falling back to the old role", async () => {
    const role = await db.tenantRole.create({
      data: {
        companyId: ids.a, code: `DIR_VIEW_${Date.now()}`, name: "Directory viewer", isSystem: false,
        permissions: { create: { companyId: ids.a, permissionKey: "employees.view" } },
      },
    });
    const grant = await db.userRoleAssignment.create({
      data: { companyId: ids.a, userId: ids.manager, roleId: role.id, scopeType: "BRANCH", scopeId: ids.a1 },
    });
    expect(await visible(ids.a, "manager", "BRANCH_MANAGER")).toEqual([ids.eA1, ids.eStaff].sort());
    await db.userRoleAssignment.update({ where: { id: grant.id }, data: { revokedAt: new Date() } });
    expect(await visible(ids.a, "manager", "BRANCH_MANAGER")).toBeNull();
  });
});

/**
 * Runtime Integration Tests — department employee code allocation.
 *
 * Requires a real (throwaway) DATABASE_URL with migrations applied.
 * Checks that concurrent allocations in one department never collide,
 * that hand-typed codes are skipped, that ranges end and that one
 * company's codes never affect another's.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/lib/db";
import { EmployeeCodeRangeFullError, allocateEmployeeCode, suggestEmployeeCodes } from "@/lib/employee-codes-server";

let tenantA: string;
let tenantB: string;
let kitchen: string;
let service: string;
let small: string;
let otherKitchen: string;

async function hire(companyId: string, departmentId: string, name: string) {
  return db.$transaction(async (tx) => {
    const next = await allocateEmployeeCode(tx, companyId, departmentId);
    if (!next) throw new Error("no range");
    return tx.employee.create({ data: { companyId, departmentId, fullName: name, employeeCode: next.code }, select: { employeeCode: true } });
  });
}

beforeAll(async () => {
  const stamp = Date.now();
  const tA = await db.tenant.create({
    data: { name: "Codes A", slug: `codes-a-${stamp}`, ownerEmail: `codes-a-${stamp}@test.com`, ownerName: "A", ownerPhone: "+201000000011", status: "ACTIVE" },
  });
  const tB = await db.tenant.create({
    data: { name: "Codes B", slug: `codes-b-${stamp}`, ownerEmail: `codes-b-${stamp}@test.com`, ownerName: "B", ownerPhone: "+201000000012", status: "ACTIVE" },
  });
  tenantA = tA.id;
  tenantB = tB.id;
  kitchen = (await db.department.create({ data: { companyId: tenantA, name: "Kitchen", employeeCodeStart: 500 } })).id;
  service = (await db.department.create({ data: { companyId: tenantA, name: "Service", code: "SRV", employeeCodeStart: 1 } })).id;
  small = (await db.department.create({ data: { companyId: tenantA, name: "Small", code: "SM", employeeCodeStart: 1, employeeCodeEnd: 2 } })).id;
  otherKitchen = (await db.department.create({ data: { companyId: tenantB, name: "Kitchen", employeeCodeStart: 500 } })).id;
  // A code typed by hand inside Kitchen's range must be skipped.
  await db.employee.create({ data: { companyId: tenantA, fullName: "Manual", employeeCode: "503" } });
});

afterAll(async () => {
  await db.employee.deleteMany({ where: { companyId: { in: [tenantA, tenantB] } } });
  await db.department.deleteMany({ where: { companyId: { in: [tenantA, tenantB] } } });
  await db.tenant.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
  await db.$disconnect();
});

describe("department employee code allocation", () => {
  it("suggests the next code per numbered department", async () => {
    const s = await suggestEmployeeCodes(tenantA);
    expect(s[kitchen]).toBe("500");
    expect(s[service]).toBe("SRV-1");
    expect(s[small]).toBe("SM-1");
  });

  it("gives concurrent hires in one department distinct codes and skips taken ones", async () => {
    const results = await Promise.all(Array.from({ length: 6 }, (_, i) => hire(tenantA, kitchen, `Cook ${i}`)));
    const codes = results.map((r) => r.employeeCode).sort((a, b) => Number(a) - Number(b));
    expect(codes).toEqual(["500", "501", "502", "504", "505", "506"]);
    const dept = await db.department.findUniqueOrThrow({ where: { id: kitchen } });
    expect(dept.nextEmployeeNumber).toBe(507);
  });

  it("uses the prefix and stops at the end of the range", async () => {
    expect((await hire(tenantA, small, "S1")).employeeCode).toBe("SM-1");
    expect((await hire(tenantA, small, "S2")).employeeCode).toBe("SM-2");
    await expect(hire(tenantA, small, "S3")).rejects.toBeInstanceOf(EmployeeCodeRangeFullError);
    expect((await suggestEmployeeCodes(tenantA))[small]).toBeNull();
  });

  it("keeps companies separate", async () => {
    expect((await hire(tenantB, otherKitchen, "Other cook")).employeeCode).toBe("500");
  });

  it("does not allocate in another company's department", async () => {
    const r = await db.$transaction((tx) => allocateEmployeeCode(tx, tenantB, kitchen));
    expect(r).toBeNull();
  });
});

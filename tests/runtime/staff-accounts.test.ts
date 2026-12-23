/** Runtime tests — one Excel file to employees, payroll profiles and app accounts. SCALE=1000 runs it at that size. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";

const session = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", async (original) => ({ ...(await original<typeof import("@/lib/auth/session")>()), getSession: session }));

import { commitImportAction, previewImportAction } from "@/app/(tenant)/employees/import/actions";
import { openAccountsAction } from "@/app/(tenant)/employees/accounts/actions";
import { POST as login } from "@/app/api/mobile/auth/login/route";
import { accountStatus, type AccountResult } from "@/lib/employees/accounts";
import { IMPORT_COLUMNS } from "@/lib/employees/import";
import { employeesMissingPayrollProfile, generatePayrollRun } from "@/lib/hr/payroll";

const N = Number(process.env.SCALE ?? 45);
const db = new PrismaClient();
const u = `sa${Date.now()}`;
let companyId: string, ownerId: string, planId: string;
const opened: Array<Extract<AccountResult, { ok: true }>> = [];
let ids: string[] = [];
const time = async <T,>(label: string, work: () => Promise<T>) => { const start = Date.now(); const result = await work(); if (process.env.SCALE) process.stderr.write(`TIME ${label}: ${Date.now() - start}ms\n`); return result; };

async function file(rows: Array<Partial<Record<(typeof IMPORT_COLUMNS)[number]["key"], string | number>>>) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("x");
  ws.columns = IMPORT_COLUMNS.map((c) => ({ header: c.ar, key: c.key }));
  rows.forEach((r) => ws.addRow(r));
  const fd = new FormData();
  fd.set("file", new File([new Uint8Array(await wb.xlsx.writeBuffer())], "staff.xlsx"));
  return fd;
}
const signIn = async (phone: string, password: string, newPassword?: string) => login(new NextRequest("http://localhost/api/mobile/auth/login", { method: "POST", body: JSON.stringify({ phone, password, newPassword }) }));
const phoneOf = (i: number) => `10${String(10_000_000 + i)}`; // as Excel leaves 010…, without the 0

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", "local-test-staff-accounts-secret-2026");
  vi.stubEnv("MOBILE_PHONE_PASSWORD_PILOT", "true");
  planId = (await db.plan.create({ data: { slug: u, name: u, priceMonthly: 0, maxBranches: 50, maxEmployees: 5000 } })).id;
  companyId = (await db.tenant.create({ data: { slug: u, name: "Big Co", status: "ACTIVE", ownerName: "O", ownerEmail: `${u}@x.test`, ownerPhone: "0", subscription: { create: { planId, status: "ACTIVE" } }, settings: { create: {} } } })).id;
  ownerId = (await db.user.create({ data: { companyId, name: "Owner", email: `${u}@x.test`, passwordHash: "x", role: "COMPANY_OWNER" } })).id;
  await db.branch.create({ data: { companyId, name: "الرئيسي", code: "M" } });
  session.mockResolvedValue({ kind: "tenant", tenantId: companyId, sub: ownerId, role: "COMPANY_OWNER", email: `${u}@x.test`, name: "Owner" });
});
afterAll(async () => {
  await db.auditLog.deleteMany({ where: { companyId } });
  await db.payrollRun.deleteMany({ where: { companyId } });
  await db.employee.updateMany({ where: { companyId }, data: { userId: null } });
  await db.tenant.delete({ where: { id: companyId } });
  await db.plan.delete({ where: { id: planId } });
  await db.$disconnect();
});

describe("a large company from one file", () => {
  it("saves everyone with a salary, and nobody when a row is wrong", async () => {
    const wrong = await previewImportAction(await file([{ fullName: "Aa", employeeCode: "1", branch: "الرئيسي", salary: "كتير" }, { fullName: "Bb", employeeCode: "2", branch: "الرئيسي", bankAccount: "123" }]));
    expect(wrong.ok).toBe(false);
    expect("rows" in wrong && wrong.rows.map((r) => r.errors)).toEqual([["SALARY_INVALID"], ["SALARY_REQUIRED"]]);

    // The last three: no mobile, a bad one, and one repeated.
    const rows = Array.from({ length: N }, (_, i) => ({
      fullName: `موظف ${i}`, employeeCode: String(1000 + i), branch: "الرئيسي", startDate: "2026-01-01", salary: 8000 + i, bankName: "CIB", bankAccount: `10002000${i}`,
      phone: i === N - 1 ? "" : i === N - 2 ? "123456789" : i === N - 3 ? phoneOf(0) : phoneOf(i),
    }));
    const form = await file(rows);
    const result = await time("import", () => commitImportAction(form));
    if (!result.ok) throw new Error(result.error);
    ids = result.ids;
    expect(ids).toHaveLength(N);
    expect(await employeesMissingPayrollProfile(companyId, 2026, 11)).toEqual([]);
    expect(await db.payrollProfile.findFirst({ where: { employeeId: ids[5] } })).toMatchObject({ baseSalary: 8005, bankName: "CIB", bankAccount: "100020005" });
  }, 240_000);

  it("opens an account for each, says why for the rest, and only the owner may", async () => {
    session.mockResolvedValueOnce({ kind: "tenant", tenantId: companyId, sub: ownerId, role: "HR_ADMIN", email: "h", name: "h" });
    expect(await openAccountsAction(ids.slice(0, 1))).toEqual({ ok: false });
    const all: AccountResult[] = [];
    await time("accounts", async () => {
      for (let i = 0; i < ids.length; i += 40) {
        const answer = await openAccountsAction(ids.slice(i, i + 40));
        if (!answer.ok) throw new Error("refused");
        all.push(...answer.results);
      }
    });
    opened.push(...all.filter((r): r is Extract<AccountResult, { ok: true }> => r.ok));
    expect(opened).toHaveLength(N - 3);
    expect(all.flatMap((r) => (r.ok ? [] : r.reason)).sort()).toEqual(["BAD_PHONE", "DUPLICATE_PHONE", "NO_PHONE"]);
    expect(new Set(opened.map((r) => r.password)).size).toBe(opened.length);
    const status = await accountStatus(companyId);
    expect([status.missing.length, status.waiting.length, status.active]).toEqual([3, N - 3, 0]);
    // Nothing readable is kept.
    const log = await db.auditLog.findMany({ where: { companyId } });
    expect(JSON.stringify(log)).not.toContain(opened[0].password);
  }, 400_000);

  it("the employee signs in days later, must choose a password, and a new list does not disturb them", async () => {
    const [first, second, third] = opened;
    await db.user.updateMany({ where: { companyId, mobilePhoneOnly: true }, data: { mobilePhoneBoundAt: new Date(Date.now() - 6 * 86_400_000) } });
    expect((await signIn(first.phone, first.password)).status).toBe(409);
    expect((await signIn(first.phone, first.password, "mona2026")).status).toBe(200);
    const again = await openAccountsAction([first.id, second.id]);
    expect(again.ok && again.results.map((r) => (r.ok ? "new" : r.reason))).toEqual(["HAS_ACCOUNT", "new"]);
    expect((await signIn(second.phone, second.password)).status).toBe(401);
    expect((await signIn(first.phone, "mona2026")).status).toBe(200);
    await db.user.updateMany({ where: { employeeId: third.id }, data: { mobilePhoneBoundAt: new Date(Date.now() - 8 * 86_400_000) } });
    expect((await (await signIn(third.phone, third.password)).json()).error).toBe("TEMP_PASSWORD_EXPIRED");
  });

  it("payroll runs for all of them", async () => {
    const run = await time("payroll", () => generatePayrollRun({ companyId, year: 2026, month: 11, createdById: ownerId }));
    expect(run.linesCreated).toBe(N);
  }, 200_000);
});

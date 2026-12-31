/** Runtime tests — imports, the public demo, self sign-up, payroll guard and exports in a trial. Real database. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("next-intl/server", () => ({ getLocale: vi.fn(async () => "ar"), getTranslations: vi.fn(async () => (key: string) => key) }));

import { cookies, headers } from "next/headers";
import { getSession } from "@/lib/auth/session";
import { signupRequestAction } from "@/app/(auth)/actions";
import { proxy } from "@/proxy";
import { importDataAction } from "@/app/(tenant)/hr/import/actions";
import { createPayrollRunAction } from "@/app/(tenant)/hr/actions";
import { GET as reportsCsv } from "@/app/api/tenant/reports/csv/route";
import { provisionCompanyFromLead } from "@/lib/onboarding/provision-company";
import { statutoryConfigFrom } from "@/lib/hr/statutory-config";

const SECRET = "battend-test-secret-1234567890-abcdefgh";
const db = new PrismaClient();
const u = `lr${Date.now()}`;
const mail = (name: string) => `${name}-${u}@launch.test`;
let companyId: string, ownerId: string, adminId: string, trialPlan: string | null = null;
const emp: Record<string, string> = {};
let jar: string | undefined;

async function token(payload: Record<string, unknown>) {
  return new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(SECRET));
}
async function actAs(extra: Record<string, unknown> = {}) {
  jar = await token({ kind: "tenant", role: "COMPANY_OWNER", sub: ownerId, name: "Owner", email: mail("boss"), tenantId: companyId, ...extra });
  vi.mocked(cookies).mockResolvedValue({ get: (name: string) => (name === "battend_session" && jar ? { name, value: jar } : undefined), set: vi.fn(), delete: vi.fn() } as never);
}
const method = (value: string | null) => vi.mocked(headers).mockResolvedValue(new Headers(value ? { "x-battend-method": value } : {}) as never);
function upload(kind: string, text: string, save = false, leaveRevision?: string) {
  const fd = new FormData();
  fd.set("kind", kind);
  fd.set("file", new File([text], "f.csv"));
  if (save) fd.set("save", "1");
  if (leaveRevision) fd.set("leaveRevision", leaveRevision);
  return importDataAction(fd);
}
const signup = (email: string) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ companyName: "Self Cafe", contactName: "Sara", phone: "+201005550000", email, employeesCount: "5", branchesCount: "1" })) fd.set(k, v);
  return signupRequestAction({ ok: false }, fd);
};

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  adminId = (await db.platformUser.create({ data: { email: mail("admin"), passwordHash: "x", name: "Admin", role: "SUPER_ADMIN", status: "ACTIVE" } })).id;
  if (!(await db.plan.findUnique({ where: { slug: "trial" } }))) trialPlan = (await db.plan.create({ data: { slug: "trial", name: "Trial", priceMonthly: 0, maxBranches: 1, maxEmployees: 10, isTrial: true, isActive: true } })).id;
  const lead = await db.lead.create({ data: { name: "Boss", company: "Launch Co", phone: "+201001112223", email: mail("boss"), sourcePage: "SIGNUP" } });
  const made = await provisionCompanyFromLead({ leadId: lead.id, companyName: "Launch Co", ownerName: "Boss", ownerEmail: mail("boss"), ownerPhone: "+201001112223", businessType: "OTHER", city: null, employeesCount: 3, branchesCount: 1, billing: { mode: "TRIAL" }, actor: { id: adminId, email: mail("admin") } });
  if (!made.ok) throw new Error(made.code);
  companyId = made.tenantId;
  ownerId = (await db.user.create({ data: { companyId, name: "Boss", email: mail("boss"), passwordHash: "x", role: "COMPANY_OWNER", status: "ACTIVE" } })).id;
  const branch = await db.branch.create({ data: { companyId, name: "Main", code: "M" } });
  for (const code of ["007", "008"]) emp[code] = (await db.employee.create({ data: { companyId, employeeCode: code, fullName: `E${code}`, branchId: branch.id, status: "ACTIVE", startDate: new Date("2026-01-01") } })).id;
  await actAs();
});

afterAll(async () => {
  const tenants = (await db.lead.findMany({ where: { email: { endsWith: `${u}@launch.test` } }, select: { tenantId: true } })).flatMap((l) => l.tenantId ?? []);
  await db.systemSetting.updateMany({ data: { selfSignupEnabled: false } });
  await db.lead.deleteMany({ where: { email: { endsWith: `${u}@launch.test` } } });
  for (const model of ["userInvitationRole", "userInvitation", "userRoleAssignment", "tenantRolePermission", "tenantRole", "auditLog", "attendanceDay", "punch"] as const) await (db[model] as never as { deleteMany(a: unknown): Promise<unknown> }).deleteMany({ where: { companyId: { in: tenants } } });
  await db.subscription.deleteMany({ where: { tenantId: { in: tenants } } });
  await db.tenant.deleteMany({ where: { id: { in: tenants } } });
  await db.platformAuditLog.deleteMany({ where: { actorEmail: { endsWith: `${u}@launch.test` } } });
  await db.platformUser.deleteMany({ where: { id: adminId } });
  if (trialPlan) await db.plan.deleteMany({ where: { id: trialPlan } });
  await db.$disconnect();
});

describe("importing", () => {
  const log = "  7\t2026-11-01 08:00:10\t1\t0\t1\t0\r\n  7\t2026-11-01 17:00:00\t1\t0\t1\t0\r\n  7\t2026-11-02 22:00:00\t1\t0\t1\t0\r\n  7\t2026-11-03 06:00:00\t1\t0\t1\t0\r\n  99\t2026-11-01 08:00:00\t1\t0\t1\t0\r\n";

  it("reads a ZKTeco log, reports unknown codes, and the same file twice adds nothing", async () => {
    const check = await upload("attendance", log);
    expect(check).toMatchObject({ step: "attendance", preview: { ok: true, source: "DEVICE", shifts: 2, newPunches: 4, skipped: [{ reason: "NO_EMPLOYEE", count: 1, examples: ["99"] }] } });
    expect(await db.punch.count({ where: { companyId } })).toBe(0);
    expect(await upload("attendance", log, true)).toEqual({ step: "done", count: 4 });
    const days = await db.attendanceDay.findMany({ where: { companyId }, orderBy: { date: "asc" } });
    expect(days.map((d) => [d.date.toISOString().slice(0, 10), d.workedMinutes])).toEqual([["2026-11-01", 540], ["2026-11-02", 480]]);
    expect(await upload("attendance", log, true)).toMatchObject({ step: "attendance", preview: { ok: false, newPunches: 0 } });
    expect(await db.punch.count({ where: { companyId } })).toBe(4);
  });

  it("counts identical template rows only once and keeps distinct shifts", async () => {
    const file = "Employee code,Date,Clock in,Clock out\n008,2026-11-08,08:00,12:00\n8,2026-11-08,8:00 AM,12:00 PM\n008,2026-11-08,14:00,17:00\n";
    const preview = await upload("attendance", file);
    expect(preview).toMatchObject({ step: "attendance", preview: { ok: true, shifts: 2, newPunches: 4, skipped: [{ reason: "DUPLICATE_ROW", count: 1 }] } });
    expect(await upload("attendance", file, true)).toEqual({ step: "done", count: 4 });
    const rows = await db.punch.findMany({ where: { companyId, employeeId: emp["008"], source: "IMPORT" }, select: { type: true, timestamp: true } });
    expect(rows).toHaveLength(4);
    expect(new Set(rows.map((p) => `${p.type}|${p.timestamp.toISOString()}`)).size).toBe(4);
    expect(await upload("attendance", file, true)).toMatchObject({ step: "attendance", preview: { ok: false, newPunches: 0 } });
  });

  it("never touches a day the app recorded or a month whose payroll is approved", async () => {
    await db.punch.create({ data: { companyId, employeeId: emp["008"], type: "CLOCK_IN", timestamp: new Date("2026-11-05T07:00:00Z"), source: "MOBILE_APP", status: "ACCEPTED" } });
    const run = await db.payrollRun.create({ data: { companyId, year: 2026, month: 10, status: "APPROVED" } });
    const check = await upload("attendance", "Employee code,Date,Clock in,Clock out\n008,2026-11-05,09:00,17:00\n008,2026-10-05,09:00,17:00\n008,2026-11-06,,\n");
    expect(check).toMatchObject({ preview: { ok: false, source: "TEMPLATE", newPunches: 0 } });
    if (check.step === "attendance") expect(check.preview.skipped.map((s) => s.reason).sort()).toEqual(["ALREADY_RECORDED", "PERIOD_CLOSED"]);
    await db.payrollRun.delete({ where: { id: run.id } });
  });

  it("sets leave days left, keeping what was used", async () => {
    const types = await db.leaveType.findMany({ where: { companyId, annualAllowanceDays: { gt: 0 } } });
    expect(types.length).toBeGreaterThan(0);
    const file = `كود الموظف,نوع الإجازة,الأيام المتبقية\n7,${types[0].code},9\n8,${types[0].code},\n`;
    const reviewed = await upload("leave", file);
    expect(reviewed).toMatchObject({ step: "balances", preview: { ok: true } });
    if (reviewed.step !== "balances") throw new Error("Expected leave preview");
    expect(await upload("leave", file, true)).toEqual({ step: "error", error: "LEAVE_PREVIEW_CHANGED" });
    expect(await upload("leave", file, true, reviewed.preview.revision)).toEqual({ step: "done", count: 1 });
    expect(await db.leaveBalance.findFirst({ where: { companyId, employeeId: emp["007"], leaveTypeId: types[0].id } })).toMatchObject({ remaining: 9, openingBalance: 9 });
    expect(await upload("leave", `كود الموظف,نوع الإجازة,الأيام المتبقية\n7,nope,9.5\n`, true)).toMatchObject({ step: "balances", preview: { ok: false, rows: [{ errors: ["TYPE_NOT_FOUND", "DAYS_INVALID"] }] } });
  });

  it("splits a past advance into monthly deductions, once", async () => {
    const file = "كود الموظف,المبلغ المتبقي,عدد الأقساط,أول شهر خصم\n007,1000,3,2027-01\n";
    expect(await upload("advances", file, true)).toEqual({ step: "done", count: 1 });
    const rows = await db.salaryAdvance.findMany({ where: { companyId }, orderBy: { deductMonth: "asc" } });
    expect(rows.map((r) => [r.amount, r.status, r.deductMonth?.toISOString().slice(0, 7)])).toEqual([[334, "APPROVED", "2027-01"], [333, "APPROVED", "2027-02"], [333, "APPROVED", "2027-03"]]);
    expect(await upload("advances", file, true)).toMatchObject({ step: "balances", preview: { ok: false } });
  });
});

describe("a new company", () => {
  it("starts with insurance and tax on, following the law, not confirmed", async () => {
    const settings = await db.companySettings.findUniqueOrThrow({ where: { companyId } });
    expect(statutoryConfigFrom(settings.statutoryConfig)).toMatchObject({ insurance: { enabled: true, followLaw: true } });
    expect(statutoryConfigFrom(settings.statutoryConfig).confirmedAt ?? null).toBeNull();
  });
  it("can export during the trial", async () => {
    const res = await reportsCsv(new NextRequest("http://localhost/api/tenant/reports/csv?type=attendance"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/csv");
    expect(await res.text()).toContain("Employee Code");
  });
  it("legacy attendance is the daily export, with the same dates and validation", async () => {
    const params = "&from=2026-11-01&to=2026-11-02";
    const alias = await reportsCsv(new NextRequest(`http://localhost/api/tenant/reports/csv?type=attendance${params}`));
    const daily = await reportsCsv(new NextRequest(`http://localhost/api/tenant/reports/csv?type=daily${params}`));
    expect(alias.status).toBe(200);
    expect(daily.status).toBe(200);
    const body = await alias.text();
    expect(body).toContain("E007");
    expect(body).toBe(await daily.text());
    expect((await reportsCsv(new NextRequest("http://localhost/api/tenant/reports/csv?type=unknown"))).status).toBe(400);
  });
  it("cannot make a payroll run while someone has no payroll profile", async () => {
    const fd = new FormData();
    fd.set("month", "11"); fd.set("year", "2026");
    const result = await createPayrollRunAction(null, fd) as { ok: boolean; missing?: unknown[] };
    expect(result.ok).toBe(false);
    expect(result.missing).toHaveLength(2);
    expect(await db.payrollRun.count({ where: { companyId } })).toBe(0);
  });
});

describe("the public demo", () => {
  it("has an identity on page views only", async () => {
    await actAs({ demo: true });
    method("GET");
    expect(await getSession()).toMatchObject({ demo: true, tenantId: companyId });
    for (const value of ["POST", null]) {
      method(value);
      expect(await getSession(), String(value)).toBeNull();
      expect(await upload("advances", "code,amount\n7,5\n", true)).toEqual({ step: "error", error: "UNAUTHORIZED" });
    }
  });
  it("is refused every write at the door, and a client cannot fake the method", async () => {
    const cookie = `battend_session=${jar}`;
    const refused = await proxy(new NextRequest("http://localhost/employees", { method: "POST", headers: { cookie } }));
    expect(refused.status).toBe(403);
    expect(refused.headers.get("x-battend-demo")).toBe("1");
    const publicPage = await proxy(new NextRequest("http://localhost/login", { method: "POST", headers: { cookie, "x-battend-method": "GET" } }));
    expect(publicPage.headers.get("x-middleware-request-x-battend-method")).toBe("POST");
    await actAs();
  });
});

describe("self sign-up", () => {
  const sent: Array<{ to: Array<{ email: string }>; subject: string; htmlContent: string }> = [];

  it("stays a request while email is off, even when turned on", async () => {
    await db.systemSetting.upsert({ where: { isMain: true }, update: { selfSignupEnabled: true }, create: { isMain: true, selfSignupEnabled: true } });
    expect(await signup(mail("noemail"))).toEqual({ ok: true });
    expect((await db.lead.findFirstOrThrow({ where: { email: mail("noemail") } })).tenantId).toBeNull();
  });

  it("opens a trial and emails the link; a second try says the same and only emails", async () => {
    vi.stubEnv("EMAIL_PROVIDER", "brevo"); vi.stubEnv("BREVO_API_KEY", "test"); vi.stubEnv("EMAIL_FROM", "TeamLano <a@b.co>");
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { expect(url).toBe("https://api.brevo.com/v3/smtp/email"); sent.push(JSON.parse(String(init.body))); return Response.json({ messageId: "1" }, { status: 201 }); }));
    const email = mail("self");
    expect(await signup(email)).toEqual({ ok: true, checkEmail: true });
    const tenant = await db.tenant.findFirstOrThrow({ where: { ownerEmail: email }, include: { subscription: true } });
    expect(tenant.subscription?.status).toBe("TRIALING");
    expect(sent[0]).toMatchObject({ to: [{ email }] });
    expect(sent[0].htmlContent).toMatch(/invite[^"]*token=/);
    expect(await signup(email)).toEqual({ ok: true, checkEmail: true });
    expect(await db.tenant.count({ where: { ownerEmail: email } })).toBe(1);
    expect(sent[1].htmlContent).not.toMatch(/token=/);
    vi.unstubAllGlobals();
  });
});

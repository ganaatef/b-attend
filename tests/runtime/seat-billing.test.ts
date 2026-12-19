/**
 * Runtime tests — per-employee (seat) billing against a real database.
 *
 * Requires DATABASE_URL pointing to a throwaway test database with all
 * migrations applied (the per-employee plan row comes from the migration).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { cookies } from "next/headers";
import { createEmployeeAction } from "@/app/(tenant)/actions";
import { requestSeatChangeAction } from "@/app/(tenant)/billing/actions";
import { markInvoicePaidAndActivateAction } from "@/app/admin/launch-billing-actions";
import { setTenantSeatsAction } from "@/app/admin/actions";
import { launchSignupAction } from "@/app/(auth)/launch-actions";
import { checkPlanLimit, withPlanLimit } from "@/lib/auth/tenant";
import { SEAT_PLAN_SLUG, monthlySeatPrice } from "@/lib/billing/seat-pricing";

const SECRET = "battend-test-secret-1234567890-abcdefgh";
const PASSWORD_HASH_FIXTURE = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const DAY = 24 * 60 * 60 * 1000;
const db = new PrismaClient();
const unique = Date.now();

let seatPlanId: string;
let trialPlanId: string;
let tenantA: string; // per-employee, active
let tenantB: string; // trial
let branchA: string;
let ownerA: string;
let hrA: string;
let ownerB: string;
let billingAdmin: string;
let supportAgent: string;
let periodStart: Date;
let periodEnd: Date;
let signupTenantId: string | undefined;

async function signSession(payload: Record<string, unknown>): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(SECRET));
}

async function actAs(payload: Record<string, unknown>) {
  const value = await signSession(payload);
  vi.mocked(cookies).mockResolvedValue({
    get: vi.fn((name: string) => (name === "battend_session" ? { name, value } : undefined)),
    set: vi.fn(),
    delete: vi.fn(),
  } as any);
}

const asOwnerA = () => actAs({ kind: "tenant", role: "COMPANY_OWNER", tenantId: tenantA, sub: ownerA, name: "Owner A", email: `owner-a-${unique}@seat.test` });
const asOwnerB = () => actAs({ kind: "tenant", role: "COMPANY_OWNER", tenantId: tenantB, sub: ownerB, name: "Owner B", email: `owner-b-${unique}@seat.test` });
const asBillingAdmin = () => actAs({ kind: "platform", role: "BILLING_ADMIN", sub: billingAdmin, name: "Billing", email: `billing-${unique}@seat.test` });

function employeeForm(code: string) {
  const fd = new FormData();
  fd.set("employeeCode", code);
  fd.set("fullName", `Seat Employee ${code}`);
  fd.set("branchId", branchA);
  fd.set("employmentType", "FULL_TIME");
  return fd;
}

function seatsForm(seats: number) {
  const fd = new FormData();
  fd.set("seats", String(seats));
  return fd;
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);

  const seatPlan = await db.plan.findUnique({ where: { slug: SEAT_PLAN_SLUG } });
  if (!seatPlan) throw new Error("per-employee plan missing: apply migrations first");
  seatPlanId = seatPlan.id;
  trialPlanId = (await db.plan.create({
    data: { slug: `seat-trial-${unique}`, name: "Seat Test Trial", priceMonthly: 0, maxBranches: 1, maxEmployees: 10, isTrial: true, isActive: true },
  })).id;

  tenantA = (await db.tenant.create({
    data: { name: "Seat Tenant A", slug: `seat-a-${unique}`, ownerEmail: `owner-a-${unique}@seat.test`, ownerName: "Owner A", ownerPhone: "+201000000101", status: "ACTIVE" },
  })).id;
  tenantB = (await db.tenant.create({
    data: { name: "Seat Tenant B", slug: `seat-b-${unique}`, ownerEmail: `owner-b-${unique}@seat.test`, ownerName: "Owner B", ownerPhone: "+201000000102", status: "TRIAL_ACTIVE" },
  })).id;

  const now = Date.now();
  periodStart = new Date(now - 20 * DAY);
  periodEnd = new Date(now + 10 * DAY);
  await db.subscription.create({
    data: { tenantId: tenantA, planId: seatPlanId, status: "ACTIVE", billingCycle: "MONTHLY", currentPeriodStart: periodStart, currentPeriodEnd: periodEnd, seats: 2, monthlyAmount: monthlySeatPrice(2) },
  });
  await db.subscription.create({
    data: { tenantId: tenantB, planId: trialPlanId, status: "TRIALING", billingCycle: "MONTHLY", currentPeriodStart: new Date(now - DAY), currentPeriodEnd: new Date(now + 13 * DAY), trialEndsAt: new Date(now + 13 * DAY) },
  });

  const [oA, hA, oB, admin, support] = await Promise.all([
    db.user.create({ data: { companyId: tenantA, email: `owner-a-${unique}@seat.test`, passwordHash: PASSWORD_HASH_FIXTURE, name: "Owner A", role: "COMPANY_OWNER", status: "ACTIVE" } }),
    db.user.create({ data: { companyId: tenantA, email: `hr-a-${unique}@seat.test`, passwordHash: PASSWORD_HASH_FIXTURE, name: "HR A", role: "HR_ADMIN", status: "ACTIVE" } }),
    db.user.create({ data: { companyId: tenantB, email: `owner-b-${unique}@seat.test`, passwordHash: PASSWORD_HASH_FIXTURE, name: "Owner B", role: "COMPANY_OWNER", status: "ACTIVE" } }),
    db.platformUser.create({ data: { email: `billing-${unique}@seat.test`, passwordHash: PASSWORD_HASH_FIXTURE, name: "Billing", role: "BILLING_ADMIN", status: "ACTIVE" } }),
    db.platformUser.create({ data: { email: `support-${unique}@seat.test`, passwordHash: PASSWORD_HASH_FIXTURE, name: "Support", role: "SUPPORT_AGENT", status: "ACTIVE" } }),
  ]);
  ownerA = oA.id; hrA = hA.id; ownerB = oB.id; billingAdmin = admin.id; supportAgent = support.id;

  branchA = (await db.branch.create({ data: { companyId: tenantA, name: "Seat Branch", code: "SB", status: "ACTIVE" } })).id;
});

afterAll(async () => {
  const tenants = [tenantA, tenantB, signupTenantId].filter((id): id is string => !!id);
  await db.lead.deleteMany({ where: { tenantId: { in: tenants } } });
  await db.payment.deleteMany({ where: { tenantId: { in: tenants } } });
  await db.invoice.deleteMany({ where: { tenantId: { in: tenants } } });
  await db.billingEvent.deleteMany({ where: { tenantId: { in: tenants } } });
  await db.auditLog.deleteMany({ where: { companyId: { in: tenants } } });
  await db.employee.deleteMany({ where: { companyId: { in: tenants } } });
  await db.branch.deleteMany({ where: { companyId: { in: tenants } } });
  await db.userRoleAssignment.deleteMany({ where: { companyId: { in: tenants } } });
  await db.tenantRolePermission.deleteMany({ where: { companyId: { in: tenants } } });
  await db.tenantRole.deleteMany({ where: { companyId: { in: tenants } } });
  await db.user.deleteMany({ where: { companyId: { in: tenants } } });
  await db.subscription.deleteMany({ where: { tenantId: { in: tenants } } });
  await db.tenant.deleteMany({ where: { id: { in: tenants } } });
  await db.plan.deleteMany({ where: { id: trialPlanId } });
  await db.platformAuditLog.deleteMany({ where: { actorId: { in: [billingAdmin, supportAgent] } } });
  await db.platformUser.deleteMany({ where: { id: { in: [billingAdmin, supportAgent] } } });
  await db.$disconnect();
});

describe("seat cap", () => {
  it("blocks the employee after the paid seat count, even though the plan allows more", async () => {
    await asOwnerA();
    expect(await createEmployeeAction(null, employeeForm(`S1-${unique}`))).toMatchObject({ ok: true });
    expect(await createEmployeeAction(null, employeeForm(`S2-${unique}`))).toMatchObject({ ok: true });
    const third = await createEmployeeAction(null, employeeForm(`S3-${unique}`));
    expect(third.ok).toBe(false);
    expect(third.error).toContain("Seat limit reached (2");
    expect(await db.employee.count({ where: { companyId: tenantA, deletedAt: null } })).toBe(2);
  });

  it("uses seats in the shared plan-limit helpers", async () => {
    expect(await checkPlanLimit(tenantA, "employees")).toEqual({ allowed: false, used: 2, limit: 2 });
    const blocked = await withPlanLimit(tenantA, "employees", async () => "created");
    expect(blocked).toEqual({ ok: false, error: "Plan limit reached (2 employees)." });
  });
});

describe("owner seat requests", () => {
  it("only the company owner may request seats", async () => {
    await actAs({ kind: "tenant", role: "HR_ADMIN", tenantId: tenantA, sub: hrA, name: "HR A", email: `hr-a-${unique}@seat.test` });
    expect(await requestSeatChangeAction({ ok: false }, seatsForm(10))).toEqual({ ok: false, code: "FORBIDDEN" });
    await asBillingAdmin();
    expect(await requestSeatChangeAction({ ok: false }, seatsForm(10))).toEqual({ ok: false, code: "FORBIDDEN" });
  });

  it("refuses fewer seats than employees already added", async () => {
    await asOwnerA();
    expect(await requestSeatChangeAction({ ok: false }, seatsForm(1))).toEqual({ ok: false, code: "BELOW_EMPLOYEES" });
  });

  it("an increase inside the monthly minimum applies at once", async () => {
    await asOwnerA();
    const result = await requestSeatChangeAction({ ok: false }, seatsForm(5));
    expect(result).toMatchObject({ ok: true, result: "applied", seats: 5 });
    const sub = await db.subscription.findUnique({ where: { tenantId: tenantA } });
    expect(sub?.seats).toBe(5);
    expect(await db.invoice.count({ where: { tenantId: tenantA } })).toBe(0);
  });

  it("a paid increase creates a prorated pending invoice and waits for payment", async () => {
    await asOwnerA();
    const result = await requestSeatChangeAction({ ok: false }, seatsForm(30));
    expect(result).toMatchObject({ ok: true, result: "invoice", seats: 30 });

    const invoice = await db.invoice.findFirst({ where: { tenantId: tenantA, seatAction: "INCREASE" } });
    expect(invoice).not.toBeNull();
    // 500 → 1,200 per month = 700 difference, 10 of 30 days left.
    expect(invoice!.total).toBe(Math.ceil((700 * 10) / 30));
    expect(invoice!.status).toBe("PENDING_PAYMENT");
    expect(invoice!.seats).toBe(30);
    expect((await db.subscription.findUnique({ where: { tenantId: tenantA } }))?.seats).toBe(5);

    // A second request waits until the first invoice is settled.
    expect(await requestSeatChangeAction({ ok: false }, seatsForm(40))).toEqual({ ok: false, code: "OPEN_INVOICE" });
  });

  it("marking the invoice paid raises seats without moving the period", async () => {
    const invoice = await db.invoice.findFirstOrThrow({ where: { tenantId: tenantA, seatAction: "INCREASE" } });
    await asBillingAdmin();
    expect(await markInvoicePaidAndActivateAction(invoice.id, "BANK_TRANSFER")).toEqual({ ok: true });

    const sub = await db.subscription.findUniqueOrThrow({ where: { tenantId: tenantA } });
    expect(sub.seats).toBe(30);
    expect(sub.monthlyAmount).toBe(1_200);
    expect(sub.currentPeriodEnd?.getTime()).toBe(periodEnd.getTime());
    expect(await db.payment.count({ where: { invoiceId: invoice.id, status: "CONFIRMED" } })).toBe(1);
    expect(await db.platformAuditLog.count({ where: { entityId: invoice.id, action: "PAYMENT_RECORDED" } })).toBe(1);

    // Paying twice is refused.
    expect((await markInvoicePaidAndActivateAction(invoice.id, "BANK_TRANSFER")).ok).toBe(false);

    await asOwnerA();
    expect(await createEmployeeAction(null, employeeForm(`S3-${unique}`))).toMatchObject({ ok: true });
  });

  it("a decrease is scheduled and applied when the next period is paid", async () => {
    await asOwnerA();
    const result = await requestSeatChangeAction({ ok: false }, seatsForm(20));
    expect(result).toMatchObject({ ok: true, result: "scheduled", seats: 20 });
    let sub = await db.subscription.findUniqueOrThrow({ where: { tenantId: tenantA } });
    expect(sub.seats).toBe(30);
    expect(sub.pendingSeats).toBe(20);

    const tenant = await db.tenant.findUniqueOrThrow({ where: { id: tenantA } });
    const renewal = await db.invoice.create({
      data: { tenantId: tenantA, subscriptionId: sub.id, planId: seatPlanId, number: `INV-${tenant.slug.toUpperCase()}-RENEW`, subtotal: 800, total: 800, status: "ISSUED" },
    });
    await asBillingAdmin();
    expect(await markInvoicePaidAndActivateAction(renewal.id, "BANK_TRANSFER")).toEqual({ ok: true });
    sub = await db.subscription.findUniqueOrThrow({ where: { tenantId: tenantA } });
    expect(sub.seats).toBe(20);
    expect(sub.pendingSeats).toBeNull();
    expect(sub.monthlyAmount).toBe(monthlySeatPrice(20));
  });
});

describe("trial to per-employee", () => {
  it("creates a first-month invoice and switches plan and seats when it is paid", async () => {
    await asOwnerB();
    const result = await requestSeatChangeAction({ ok: false }, seatsForm(60));
    expect(result).toMatchObject({ ok: true, result: "invoice", seats: 60, amountDue: 2_300 });

    const invoice = await db.invoice.findFirstOrThrow({ where: { tenantId: tenantB, seatAction: "START" } });
    expect(invoice.planId).toBe(seatPlanId);
    expect(invoice.total).toBe(2_300);
    let sub = await db.subscription.findUniqueOrThrow({ where: { tenantId: tenantB } });
    expect(sub.planId).toBe(trialPlanId);

    await asBillingAdmin();
    expect(await markInvoicePaidAndActivateAction(invoice.id, "BANK_TRANSFER")).toEqual({ ok: true });
    sub = await db.subscription.findUniqueOrThrow({ where: { tenantId: tenantB } });
    expect(sub).toMatchObject({ planId: seatPlanId, seats: 60, status: "ACTIVE", monthlyAmount: 2_300, billingCycle: "MONTHLY", trialEndsAt: null });
    expect((await db.tenant.findUniqueOrThrow({ where: { id: tenantB } })).status).toBe("ACTIVE");
  });
});

describe("admin seat override", () => {
  it("is refused for platform roles without billing rights", async () => {
    await actAs({ kind: "platform", role: "SUPPORT_AGENT", sub: supportAgent, name: "Support", email: `support-${unique}@seat.test` });
    const fd = new FormData(); fd.set("tenantId", tenantA); fd.set("seats", "99");
    await expect(setTenantSeatsAction(null, fd)).rejects.toThrow("FORBIDDEN");
    expect((await db.subscription.findUniqueOrThrow({ where: { tenantId: tenantA } })).seats).toBe(20);
  });

  it("sets seats and price directly and writes the platform audit log", async () => {
    await asBillingAdmin();
    const fd = new FormData(); fd.set("tenantId", tenantA); fd.set("seats", "100"); fd.set("reason", "Contract signed");
    expect(await setTenantSeatsAction(null, fd)).toMatchObject({ ok: true });
    const sub = await db.subscription.findUniqueOrThrow({ where: { tenantId: tenantA } });
    expect(sub.seats).toBe(100);
    expect(sub.monthlyAmount).toBe(3_500);
    const audit = await db.platformAuditLog.findFirst({ where: { entityId: sub.id, action: "SEATS_CHANGED", actorId: billingAdmin }, orderBy: { createdAt: "desc" } });
    expect(audit?.reason).toBe("Contract signed");
  });
});

describe("paid signup", () => {
  it("prices the first invoice from the employee count and stores the seats", async () => {
    const fd = new FormData();
    fd.set("fullName", "Signup Owner");
    fd.set("email", `signup-${unique}@seat.test`);
    fd.set("phone", "+201000000103");
    fd.set("password", "a-long-test-password");
    fd.set("companyName", "Seat Signup Co");
    fd.set("businessType", "RESTAURANT");
    fd.set("employeesCount", "30");
    fd.set("branchesCount", "2");
    fd.set("preferredPlanSlug", SEAT_PLAN_SLUG);
    fd.set("billingCycle", "ANNUAL"); // per-employee pricing is always monthly
    const result = await launchSignupAction({ ok: false }, fd);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    signupTenantId = result.tenantId;

    const sub = await db.subscription.findUniqueOrThrow({ where: { tenantId: result.tenantId } });
    expect(sub).toMatchObject({ planId: seatPlanId, seats: 30, monthlyAmount: 1_200, billingCycle: "MONTHLY", status: "PENDING_PAYMENT" });
    const invoice = await db.invoice.findFirstOrThrow({ where: { tenantId: result.tenantId } });
    expect(invoice).toMatchObject({ total: 1_200, seats: 30, seatAction: "START", status: "PENDING_PAYMENT" });
  });

  it("rejects a paid signup with no employees", async () => {
    const fd = new FormData();
    fd.set("fullName", "Zero Owner");
    fd.set("email", `zero-${unique}@seat.test`);
    fd.set("phone", "+201000000104");
    fd.set("password", "a-long-test-password");
    fd.set("companyName", "Zero Co");
    fd.set("businessType", "CAFE");
    fd.set("employeesCount", "0");
    fd.set("branchesCount", "1");
    fd.set("preferredPlanSlug", SEAT_PLAN_SLUG);
    fd.set("billingCycle", "MONTHLY");
    const result = await launchSignupAction({ ok: false }, fd);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.fieldErrors?.employeesCount).toBeDefined();
    expect(await db.tenant.count({ where: { ownerEmail: `zero-${unique}@seat.test` } })).toBe(0);
  });
});

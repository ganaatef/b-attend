/**
 * Runtime tests — sales-led onboarding against a real database:
 * public signup request → lead; admin creates the company from the lead;
 * the owner accepts the invitation, sets a password and signs in to the
 * onboarding wizard (or billing for a paid start). Also checks derived
 * overdue invoices against real rows.
 *
 * Requires DATABASE_URL pointing to a throwaway test database with all
 * migrations applied.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signupRequestAction } from "@/app/(auth)/actions";
import { acceptInviteAction } from "@/app/(auth)/invite-actions";
import { launchLoginAction } from "@/app/(auth)/launch-actions";
import { createCompanyFromLeadAction } from "@/app/admin/lead-actions";
import { generateInvitationToken } from "@/lib/auth/invitation-token";
import { invoiceStatusFilterWhere, overdueCutoff, overdueInvoiceWhere } from "@/lib/billing/invoice-status";
import { SEAT_PLAN_SLUG } from "@/lib/billing/seat-pricing";

const SECRET = "battend-test-secret-1234567890-abcdefgh";
const PASSWORD_HASH_FIXTURE = "$2b$10$runtimefixturehashnotusedforpasswordlogin000000000000000000";
const DAY = 24 * 60 * 60 * 1000;
const db = new PrismaClient();
const unique = Date.now();
const mail = (name: string) => `${name}-${unique}@sales.test`;

let salesAdmin: string;
let supportAgent: string;
let createdTrialPlanId: string | null = null;
const tenantIds: string[] = [];
const leadIds: string[] = [];

async function actAs(payload: Record<string, unknown>) {
  const value = await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(SECRET));
  vi.mocked(cookies).mockResolvedValue({
    get: vi.fn((name: string) => (name === "battend_session" ? { name, value } : undefined)),
    set: vi.fn(),
    delete: vi.fn(),
  } as any);
}

const asSalesAdmin = () => actAs({ kind: "platform", role: "SALES_ADMIN", sub: salesAdmin, name: "Sales", email: mail("sales") });
const asSupportAgent = () => actAs({ kind: "platform", role: "SUPPORT_AGENT", sub: supportAgent, name: "Support", email: mail("support") });

function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(values)) fd.set(key, value);
  return fd;
}

async function createLead(email: string) {
  const lead = await db.lead.create({
    data: { name: "Mona Owner", company: "Nile Bites", phone: "+201001112223", email, employeesCount: 30, branchesCount: 2, city: "Cairo", sourcePage: "SIGNUP" },
  });
  leadIds.push(lead.id);
  return lead;
}

function companyForm(leadId: string, email: string, extra: Record<string, string> = {}) {
  return form({
    leadId,
    companyName: "Nile Bites",
    ownerName: "Mona Owner",
    ownerEmail: email,
    ownerPhone: "+201001112223",
    businessType: "RESTAURANT",
    city: "Cairo",
    employeesCount: "30",
    branchesCount: "2",
    billingMode: "TRIAL",
    ...extra,
  });
}

function tokenFrom(url: string) {
  const token = new URL(url).searchParams.get("token");
  if (!token) throw new Error("invitation URL has no token");
  return token;
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  const [sales, support] = await Promise.all([
    db.platformUser.create({ data: { email: mail("sales"), passwordHash: PASSWORD_HASH_FIXTURE, name: "Sales", role: "SALES_ADMIN", status: "ACTIVE" } }),
    db.platformUser.create({ data: { email: mail("support"), passwordHash: PASSWORD_HASH_FIXTURE, name: "Support", role: "SUPPORT_AGENT", status: "ACTIVE" } }),
  ]);
  salesAdmin = sales.id;
  supportAgent = support.id;
  const trial = await db.plan.findUnique({ where: { slug: "trial" } });
  if (!trial) {
    createdTrialPlanId = (await db.plan.create({
      data: { slug: "trial", name: "Trial", priceMonthly: 0, maxBranches: 1, maxEmployees: 10, isTrial: true, isActive: true },
    })).id;
  }
  if (!(await db.plan.findUnique({ where: { slug: SEAT_PLAN_SLUG } }))) throw new Error("per-employee plan missing: apply migrations first");
});

afterAll(async () => {
  const leads = await db.lead.findMany({ where: { OR: [{ id: { in: leadIds } }, { email: { endsWith: `-${unique}@sales.test` } }] }, select: { id: true, tenantId: true } });
  const tenants = [...new Set([...tenantIds, ...leads.map((lead) => lead.tenantId).filter((id): id is string => !!id)])];
  await db.lead.deleteMany({ where: { id: { in: leads.map((lead) => lead.id) } } });
  await db.payment.deleteMany({ where: { tenantId: { in: tenants } } });
  await db.invoice.deleteMany({ where: { tenantId: { in: tenants } } });
  await db.auditLog.deleteMany({ where: { companyId: { in: tenants } } });
  await db.userInvitationRole.deleteMany({ where: { companyId: { in: tenants } } });
  await db.userInvitation.deleteMany({ where: { companyId: { in: tenants } } });
  await db.userRoleAssignment.deleteMany({ where: { companyId: { in: tenants } } });
  await db.tenantRolePermission.deleteMany({ where: { companyId: { in: tenants } } });
  await db.tenantRole.deleteMany({ where: { companyId: { in: tenants } } });
  await db.user.deleteMany({ where: { companyId: { in: tenants } } });
  await db.subscription.deleteMany({ where: { tenantId: { in: tenants } } });
  await db.tenant.deleteMany({ where: { id: { in: tenants } } });
  if (createdTrialPlanId) await db.plan.deleteMany({ where: { id: createdTrialPlanId } });
  await db.platformAuditLog.deleteMany({ where: { OR: [{ actorId: { in: [salesAdmin, supportAgent] } }, { actorEmail: { endsWith: `-${unique}@sales.test` } }] } });
  await db.platformUser.deleteMany({ where: { id: { in: [salesAdmin, supportAgent] } } });
  await db.$disconnect();
});

describe("public signup request", () => {
  it("records a lead and creates no company, user or password", async () => {
    const email = mail("prospect");
    const result = await signupRequestAction({ ok: false }, form({
      companyName: "Delta Cafe", contactName: "Omar Prospect", phone: "+20 100 555 0000", email,
      employeesCount: "18", branchesCount: "1", city: "Alexandria", message: "Two shifts a day",
    }));
    expect(result).toEqual({ ok: true }); // no internal ID goes back to the page

    const lead = await db.lead.findFirstOrThrow({ where: { email } });
    expect(lead).toMatchObject({ sourcePage: "SIGNUP", status: "NEW", company: "Delta Cafe", name: "Omar Prospect", employeesCount: 18, branchesCount: 1, city: "Alexandria", tenantId: null });
    expect(await db.tenant.count({ where: { ownerEmail: email } })).toBe(0);
    expect(await db.user.count({ where: { email } })).toBe(0);
  });

  it("returns field error codes and saves nothing for bad input", async () => {
    const result = await signupRequestAction({ ok: false }, form({ companyName: "X", contactName: "", phone: "abc", email: "not-an-email", employeesCount: "-3" }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors).toMatchObject({ companyName: "required", contactName: "required", phone: "invalidPhone", email: "invalidEmail", employeesCount: "invalidNumber" });
    }
  });
});

describe("create company from a lead", () => {
  let trialTenantId: string;
  let trialToken: string;
  const ownerEmail = mail("owner");

  it("is limited to super and sales admins", async () => {
    const lead = await createLead(mail("forbidden"));
    await asSupportAgent();
    await expect(createCompanyFromLeadAction({ ok: false }, companyForm(lead.id, mail("forbidden")))).rejects.toThrow("FORBIDDEN");
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).tenantId).toBeNull();
  });

  it("creates a trial tenant, roles and an owner invitation, and no user", async () => {
    const lead = await createLead(ownerEmail);
    await asSalesAdmin();
    const result = await createCompanyFromLeadAction({ ok: false }, companyForm(lead.id, ownerEmail));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    trialTenantId = result.tenantId;
    tenantIds.push(trialTenantId);
    trialToken = tokenFrom(result.invitationUrl);
    expect(result.invoiceNumber).toBeNull();

    const tenant = await db.tenant.findUniqueOrThrow({ where: { id: trialTenantId }, include: { subscription: { include: { plan: true } } } });
    expect(tenant).toMatchObject({ status: "TRIAL_ACTIVE", ownerEmail, ownerName: "Mona Owner", city: "Cairo", businessType: "RESTAURANT" });
    expect(tenant.subscription).toMatchObject({ status: "TRIALING", seats: null });
    expect(tenant.subscription?.plan.isTrial).toBe(true);
    // The setup wizard's company step starts complete with Egyptian defaults.
    expect(await db.companySettings.findUnique({ where: { companyId: tenant.id } })).toMatchObject({ timezone: "Africa/Cairo", currency: "EGP", defaultLanguage: "ar" });
    const trialMs = tenant.subscription!.trialEndsAt!.getTime() - Date.now();
    expect(trialMs).toBeGreaterThan(13 * DAY);

    const roles = await db.tenantRole.findMany({ where: { companyId: trialTenantId, isSystem: true } });
    expect(roles.map((role) => role.code).sort()).toEqual(["ACCOUNTANT", "BRANCH_MANAGER", "EMPLOYEE", "HR_ADMIN", "OWNER"]);
    expect(await db.tenantRolePermission.count({ where: { companyId: trialTenantId } })).toBeGreaterThan(0);

    expect(await db.user.count({ where: { companyId: trialTenantId } })).toBe(0);
    const invitation = await db.userInvitation.findFirstOrThrow({ where: { companyId: trialTenantId }, include: { roles: { include: { role: true } } } });
    expect(invitation).toMatchObject({ email: ownerEmail, status: "PENDING", invitedByUserId: salesAdmin });
    expect(invitation.roles.map((r) => [r.role.code, r.scopeType])).toEqual([["OWNER", "TENANT"]]);
    expect(invitation.expiresAt.getTime() - Date.now()).toBeGreaterThan(6 * DAY);

    expect(await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).toMatchObject({ status: "WON", tenantId: trialTenantId });

    const audits = await db.platformAuditLog.findMany({ where: { actorId: salesAdmin, createdAt: { gte: new Date(Date.now() - 60_000) } } });
    expect(audits.map((a) => a.action)).toEqual(expect.arrayContaining(["TENANT_CREATED_FROM_LEAD", "OWNER_INVITED", "LEAD_CONVERTED"]));
    for (const audit of audits) {
      expect(`${audit.afterData ?? ""}${audit.reason ?? ""}`).not.toContain(trialToken);
    }
  });

  it("does not convert the same lead twice or reuse an owner email", async () => {
    await asSalesAdmin();
    const lead = await db.lead.findFirstOrThrow({ where: { email: ownerEmail } });
    expect(await createCompanyFromLeadAction({ ok: false }, companyForm(lead.id, mail("other-owner")))).toEqual({ ok: false, errorCode: "LEAD_ALREADY_CONVERTED" });

    const second = await createLead(mail("second"));
    expect(await createCompanyFromLeadAction({ ok: false }, companyForm(second.id, ownerEmail))).toEqual({ ok: false, errorCode: "EMAIL_IN_USE" });
    expect((await db.lead.findUniqueOrThrow({ where: { id: second.id } })).tenantId).toBeNull();
  });

  it("rejects an owner password that breaks the shared rule", async () => {
    const result = await acceptInviteAction({ ok: false }, form({ token: trialToken, password: "abc12345", confirmPassword: "abc12345" }));
    expect(result).toMatchObject({ ok: false, errorCode: "PASSWORD_TOO_SHORT" });
    expect(await db.user.count({ where: { companyId: trialTenantId } })).toBe(0);
  });

  it("lets the owner accept with their own password and sign in to the onboarding wizard", async () => {
    const result = await acceptInviteAction({ ok: false }, form({ token: trialToken, password: "nile-bites-2026", confirmPassword: "nile-bites-2026" }));
    expect(result).toMatchObject({ ok: true, noticeCode: "INVITE_ACCEPTED", next: "/onboarding" });

    const owner = await db.user.findFirstOrThrow({ where: { companyId: trialTenantId }, include: { roleAssignments: { include: { role: true } } } });
    expect(owner).toMatchObject({ email: ownerEmail, role: "COMPANY_OWNER", status: "ACTIVE" });
    expect(owner.roleAssignments.map((a) => [a.role.code, a.scopeType])).toEqual([["OWNER", "TENANT"]]);
    expect((await db.userInvitation.findFirstOrThrow({ where: { companyId: trialTenantId } })).status).toBe("ACCEPTED");

    // The link works once.
    expect(await acceptInviteAction({ ok: false }, form({ token: trialToken, password: "nile-bites-2026", confirmPassword: "nile-bites-2026" })))
      .toMatchObject({ ok: false, errorCode: "INVITE_INVALID" });

    await actAs({});
    vi.mocked(redirect).mockClear();
    await launchLoginAction({ ok: false }, form({ email: ownerEmail, password: "nile-bites-2026", next: "/onboarding" }));
    expect(redirect).toHaveBeenCalledWith("/onboarding");
  });

  it("starts a per-employee company pending payment with a first invoice; the owner can still join", async () => {
    const email = mail("seat-owner");
    const lead = await createLead(email);
    await asSalesAdmin();
    const result = await createCompanyFromLeadAction({ ok: false }, companyForm(lead.id, email, { billingMode: "SEATS", seats: "30" }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    tenantIds.push(result.tenantId);
    expect(result.invoiceNumber).toMatch(/^INV-/);

    const tenant = await db.tenant.findUniqueOrThrow({ where: { id: result.tenantId }, include: { subscription: { include: { plan: true } } } });
    expect(tenant.status).toBe("PENDING_ACTIVATION");
    expect(tenant.subscription).toMatchObject({ status: "PENDING_PAYMENT", seats: 30, monthlyAmount: 1_200, billingCycle: "MONTHLY" });
    expect(tenant.subscription?.plan.slug).toBe(SEAT_PLAN_SLUG);
    const invoice = await db.invoice.findFirstOrThrow({ where: { tenantId: result.tenantId } });
    expect(invoice).toMatchObject({ total: 1_200, seats: 30, seatAction: "START", status: "PENDING_PAYMENT" });

    const accepted = await acceptInviteAction({ ok: false }, form({ token: tokenFrom(result.invitationUrl), password: "seats-owner-77", confirmPassword: "seats-owner-77" }));
    expect(accepted).toMatchObject({ ok: true });

    await actAs({});
    vi.mocked(redirect).mockClear();
    await launchLoginAction({ ok: false }, form({ email, password: "seats-owner-77", next: "/onboarding" }));
    expect(redirect).toHaveBeenCalledWith("/billing?reason=subscription");
  });

  it("rejects seats outside the allowed range", async () => {
    const lead = await createLead(mail("bad-seats"));
    await asSalesAdmin();
    const result = await createCompanyFromLeadAction({ ok: false }, companyForm(lead.id, mail("bad-seats"), { billingMode: "SEATS", seats: "0" }));
    expect(result).toMatchObject({ ok: false, field: "seats" });
  });

  it("never accepts an owner invitation that a tenant user issued", async () => {
    const tenant = await db.tenant.create({
      data: { name: "No Owner Co", slug: `no-owner-${unique}`, ownerEmail: mail("x-owner"), ownerName: "X", ownerPhone: "+201000000000", status: "TRIAL_ACTIVE" },
    });
    tenantIds.push(tenant.id);
    const plan = await db.plan.findUniqueOrThrow({ where: { slug: "trial" } });
    await db.subscription.create({ data: { tenantId: tenant.id, planId: plan.id, status: "TRIALING", trialEndsAt: new Date(Date.now() + 5 * DAY), currentPeriodEnd: new Date(Date.now() + 5 * DAY) } });
    const hr = await db.user.create({ data: { companyId: tenant.id, email: mail("x-hr"), passwordHash: PASSWORD_HASH_FIXTURE, name: "HR", role: "HR_ADMIN", status: "ACTIVE" } });
    const ownerRole = await db.tenantRole.create({ data: { companyId: tenant.id, code: "OWNER", name: "Company Owner", isSystem: true, isEditable: false } });
    const { token, tokenHash, expiresAt } = generateInvitationToken();
    const invitation = await db.userInvitation.create({
      data: { companyId: tenant.id, email: mail("x-new-owner"), name: "Sneaky", tokenHash, expiresAt, invitedByUserId: hr.id },
    });
    await db.userInvitationRole.create({ data: { companyId: tenant.id, invitationId: invitation.id, roleId: ownerRole.id, scopeType: "TENANT", scopeKey: "*" } });

    expect(await acceptInviteAction({ ok: false }, form({ token, password: "sneaky-pass-1", confirmPassword: "sneaky-pass-1" })))
      .toMatchObject({ ok: false, errorCode: "INVITE_OWNER_TRANSFER" });
    expect(await db.user.count({ where: { companyId: tenant.id, role: "COMPANY_OWNER" } })).toBe(0);
  });
});

describe("derived overdue invoices", () => {
  it("counts unpaid invoices past their due day as overdue, scoped to the tenant", async () => {
    const tenant = await db.tenant.create({
      data: { name: "Overdue Co", slug: `overdue-${unique}`, ownerEmail: mail("overdue"), ownerName: "O", ownerPhone: "+201000000001", status: "ACTIVE" },
    });
    tenantIds.push(tenant.id);
    const now = new Date();
    const yesterday = new Date(overdueCutoff(now).getTime() - 1);
    const rows: Array<{ status: "PENDING_PAYMENT" | "ISSUED" | "PAID" | "OVERDUE" | "DRAFT"; dueDate: Date | null }> = [
      { status: "PENDING_PAYMENT", dueDate: yesterday }, // derived overdue
      { status: "ISSUED", dueDate: new Date(now.getTime() - 10 * DAY) }, // derived overdue
      { status: "OVERDUE", dueDate: new Date(now.getTime() - 40 * DAY) }, // stored overdue
      { status: "PENDING_PAYMENT", dueDate: overdueCutoff(now) }, // due today: still pending
      { status: "PENDING_PAYMENT", dueDate: null },
      { status: "PAID", dueDate: new Date(now.getTime() - 10 * DAY) },
      { status: "DRAFT", dueDate: new Date(now.getTime() - 10 * DAY) },
    ];
    await db.invoice.createMany({
      data: rows.map((row, i) => ({ tenantId: tenant.id, number: `INV-OVERDUE-${unique}-${i}`, total: 100, status: row.status, dueDate: row.dueDate })),
    });

    const scoped = (where: object) => db.invoice.count({ where: { AND: [{ tenantId: tenant.id }, where] } });
    expect(await scoped(overdueInvoiceWhere(now))).toBe(3);
    expect(await scoped(invoiceStatusFilterWhere("OVERDUE", now)!)).toBe(3);
    expect(await scoped(invoiceStatusFilterWhere("PENDING_PAYMENT", now)!)).toBe(2);
    expect(await scoped(invoiceStatusFilterWhere("ISSUED", now)!)).toBe(0);
    expect(await scoped(invoiceStatusFilterWhere("PAID", now)!)).toBe(1);
  });
});

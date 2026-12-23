/**
 * Sales-led onboarding: a platform admin turns a lead into a company.
 *
 * One transaction creates the tenant, its subscription (14-day trial, or the
 * per-employee plan waiting for its first payment), the first invoice for a
 * paid start, the built-in roles, the default leave types, and an invitation
 * for the owner. No user and no password is created: the owner sets their own
 * password from the invitation link, which the admin sends them (e.g. on
 * WhatsApp).
 *
 * The raw invitation token is returned once and never stored or logged; only
 * its hash is kept.
 */
import { giveOfficialHolidays } from "@/lib/attendance/official-holidays";
import { EGYPT_TEMPLATE } from "@/lib/hr/attendance-rules";
import { SUGGESTED_POLICY } from "@/lib/hr/penalty-policy";
import type { BusinessType } from "@prisma/client";
import { db } from "@/lib/db";
import { logPlatformEvent } from "@/lib/auth/audit";
import { seedSystemRoles } from "@/lib/auth/authorization";
import { SYSTEM_ROLE_CODES } from "@/lib/auth/permission-catalog";
import { buildInvitationUrl, generateInvitationToken } from "@/lib/auth/invitation-token";
import { MAX_SEATS, MIN_SEATS, SEAT_PLAN_SLUG, monthlySeatPrice } from "@/lib/billing/seat-pricing";
import { NEW_COMPANY_STATUTORY_CONFIG } from "@/lib/hr/statutory-config";
import { defaultLeaveTypeRows } from "@/lib/hr/leave-rules";

/** Owner invitations go out by hand, so they stay valid longer than staff ones (72 h). */
export const OWNER_INVITATION_TTL_HOURS = 7 * 24;
export const SEAT_INVOICE_DUE_DAYS = 3;

export type ProvisionBilling = { mode: "TRIAL" } | { mode: "SEATS"; seats: number };

export type ProvisionCompanyInput = {
  leadId: string;
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  businessType: BusinessType;
  city?: string | null;
  employeesCount: number;
  branchesCount: number;
  billing: ProvisionBilling;
  actor: { id: string; email: string };
};

export type ProvisionErrorCode =
  | "LEAD_NOT_FOUND"
  | "LEAD_ALREADY_CONVERTED"
  | "EMAIL_IN_USE"
  | "TRIAL_PLAN_MISSING"
  | "SEAT_PLAN_MISSING"
  | "INVALID_SEATS";

export type ProvisionCompanyResult =
  | { ok: true; tenantId: string; invitationId: string; invitationUrl: string; expiresAt: Date; invoiceNumber: string | null; trialDays: number | null }
  | { ok: false; code: ProvisionErrorCode };

class ProvisionError extends Error {
  constructor(public readonly code: ProvisionErrorCode) {
    super(code);
  }
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "company";
}

/** True when the email already signs in somewhere or is promised to another workspace. */
async function emailInUse(email: string, now: Date): Promise<boolean> {
  const [user, platformUser, tenant, invitation] = await Promise.all([
    db.user.findFirst({ where: { email, deletedAt: null }, select: { id: true } }),
    db.platformUser.findUnique({ where: { email }, select: { id: true } }),
    db.tenant.findFirst({
      where: { ownerEmail: email, deletedAt: null, status: { notIn: ["CANCELLED", "REJECTED"] } },
      select: { id: true },
    }),
    db.userInvitation.findFirst({
      where: { email, status: "PENDING", revokedAt: null, expiresAt: { gt: now } },
      select: { id: true },
    }),
  ]);
  return Boolean(user || platformUser || tenant || invitation);
}

export async function provisionCompanyFromLead(input: ProvisionCompanyInput): Promise<ProvisionCompanyResult> {
  const now = new Date();
  const ownerEmail = input.ownerEmail.trim().toLowerCase();

  const lead = await db.lead.findUnique({ where: { id: input.leadId }, select: { id: true, tenantId: true, message: true } });
  if (!lead) return { ok: false, code: "LEAD_NOT_FOUND" };
  if (lead.tenantId) return { ok: false, code: "LEAD_ALREADY_CONVERTED" };
  if (await emailInUse(ownerEmail, now)) return { ok: false, code: "EMAIL_IN_USE" };

  const isTrial = input.billing.mode === "TRIAL";
  const seats = input.billing.mode === "SEATS" ? input.billing.seats : null;
  if (seats !== null && (!Number.isInteger(seats) || seats < MIN_SEATS || seats > MAX_SEATS)) {
    return { ok: false, code: "INVALID_SEATS" };
  }

  const plan = isTrial
    ? (await db.plan.findFirst({ where: { slug: "trial", isTrial: true, isActive: true } }))
      ?? (await db.plan.findFirst({ where: { isTrial: true, isActive: true }, orderBy: { sortOrder: "asc" } }))
    : await db.plan.findFirst({ where: { slug: SEAT_PLAN_SLUG, isActive: true } });
  if (!plan) return { ok: false, code: isTrial ? "TRIAL_PLAN_MISSING" : "SEAT_PLAN_MISSING" };

  const settings = await db.systemSetting.findUnique({ where: { isMain: true }, select: { defaultTrialDays: true } });
  const trialDays = Math.max(1, settings?.defaultTrialDays ?? 14);
  const trialEndsAt = isTrial ? new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000) : null;
  const monthlyAmount = seats !== null ? monthlySeatPrice(seats) : plan.priceMonthly;
  const slug = `${slugify(input.companyName)}-${Date.now().toString(36).slice(-6)}`;
  const invitationToken = generateInvitationToken(OWNER_INVITATION_TTL_HOURS);

  let created: { tenantId: string; invitationId: string; invoiceNumber: string | null };
  try {
    created = await db.$transaction(async (tx) => {
      // Claim the lead first so two admins cannot convert it twice.
      const claimed = await tx.lead.updateMany({
        where: { id: lead.id, tenantId: null },
        data: { status: "WON" },
      });
      if (claimed.count === 0) throw new ProvisionError("LEAD_ALREADY_CONVERTED");

      const tenant = await tx.tenant.create({
        data: {
          name: input.companyName.trim(),
          slug,
          ownerEmail,
          ownerName: input.ownerName.trim(),
          ownerPhone: input.ownerPhone.trim(),
          businessType: input.businessType,
          employeesCount: input.employeesCount,
          branchesCount: input.branchesCount,
          city: input.city?.trim() || null,
          // A paid start stays pending until the first invoice is paid.
          status: isTrial ? "TRIAL_ACTIVE" : "PENDING_ACTIVATION",
          preferredPlanId: plan.id,
          billingCycle: "MONTHLY",
          message: lead.message,
          activatedAt: isTrial ? now : null,
        },
      });

      const subscription = await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          status: isTrial ? "TRIALING" : "PENDING_PAYMENT",
          billingCycle: "MONTHLY",
          trialEndsAt,
          currentPeriodStart: isTrial ? now : null,
          currentPeriodEnd: trialEndsAt,
          monthlyAmount,
          annualAmount: seats !== null ? 0 : plan.priceAnnual,
          currency: plan.currency,
          seats,
        },
      });

      let invoiceNumber: string | null = null;
      if (seats !== null) {
        invoiceNumber = `INV-${tenant.slug.toUpperCase()}-001`;
        await tx.invoice.create({
          data: {
            tenantId: tenant.id,
            subscriptionId: subscription.id,
            planId: plan.id,
            number: invoiceNumber,
            subtotal: monthlyAmount,
            discount: 0,
            tax: 0,
            total: monthlyAmount,
            currency: plan.currency,
            status: "PENDING_PAYMENT",
            dueDate: new Date(now.getTime() + SEAT_INVOICE_DUE_DAYS * 24 * 60 * 60 * 1000),
            notes: `Created with the company from a sales lead: ${seats} employees, first month.`,
            seats,
            seatAction: "START",
            createdById: input.actor.id,
          },
        });
      }

      // Company settings with Egyptian defaults, so the setup wizard's first step
      // starts complete and every time is shown in Cairo time from day one.
      await tx.companySettings.create({
        data: { companyId: tenant.id, timezone: "Africa/Cairo", currency: "EGP", defaultLanguage: "ar", statutoryConfig: JSON.stringify(NEW_COMPANY_STATUTORY_CONFIG) },
      });

      // Egyptian default leave types (annual, casual, sick, unpaid), so leave works from day one.
      await tx.leaveType.createMany({ data: defaultLeaveTypeRows(tenant.id), skipDuplicates: true });

      // A ready penalty policy to edit, and the lateness and absence rules to look
      // over. The rules start off: nothing is deducted until the company turns one on.
      await tx.penaltyPolicyItem.createMany({ data: SUGGESTED_POLICY.map((item, sortOrder) => ({ ...item, companyId: tenant.id, sortOrder })) });
      await tx.attendanceRule.createMany({ data: EGYPT_TEMPLATE.map((rule) => ({ ...rule, companyId: tenant.id, active: false, createdById: input.actor.id })) });

      await giveOfficialHolidays(tenant.id, tx);

      const roles = await seedSystemRoles(tx, tenant.id);
      const ownerRole = roles.find((role) => role.code === SYSTEM_ROLE_CODES.OWNER);
      if (!ownerRole) throw new Error("SYSTEM_ROLE_NOT_FOUND");

      // The owner joins through the normal invitation flow and sets their own
      // password. invitedByUserId is the platform admin: acceptance only
      // allows an OWNER invitation that a platform user issued.
      const invitation = await tx.userInvitation.create({
        data: {
          companyId: tenant.id,
          email: ownerEmail,
          name: input.ownerName.trim(),
          tokenHash: invitationToken.tokenHash,
          status: "PENDING",
          expiresAt: invitationToken.expiresAt,
          invitedByUserId: input.actor.id,
        },
      });
      await tx.userInvitationRole.create({
        data: {
          companyId: tenant.id,
          invitationId: invitation.id,
          roleId: ownerRole.id,
          scopeType: "TENANT",
          scopeId: null,
          scopeKey: "*",
        },
      });

      await tx.lead.update({ where: { id: lead.id }, data: { tenantId: tenant.id, status: "WON" } });

      return { tenantId: tenant.id, invitationId: invitation.id, invoiceNumber };
    });
  } catch (error) {
    if (error instanceof ProvisionError) return { ok: false, code: error.code };
    throw error;
  }

  await logPlatformEvent({
    actorId: input.actor.id,
    actorEmail: input.actor.email,
    action: "TENANT_CREATED_FROM_LEAD",
    entityType: "Tenant",
    entityId: created.tenantId,
    reason: isTrial ? `Trial (${trialDays} days)` : `Per employee: ${seats} seats, awaiting first payment`,
    afterData: {
      leadId: lead.id,
      planId: plan.id,
      status: isTrial ? "TRIAL_ACTIVE" : "PENDING_ACTIVATION",
      seats,
      monthlyAmount,
      invoiceNumber: created.invoiceNumber,
    },
  });
  await logPlatformEvent({
    actorId: input.actor.id,
    actorEmail: input.actor.email,
    action: "OWNER_INVITED",
    entityType: "UserInvitation",
    entityId: created.invitationId,
    afterData: { tenantId: created.tenantId, email: ownerEmail, expiresAt: invitationToken.expiresAt },
  });
  await logPlatformEvent({
    actorId: input.actor.id,
    actorEmail: input.actor.email,
    action: "LEAD_CONVERTED",
    entityType: "Lead",
    entityId: lead.id,
    afterData: { tenantId: created.tenantId, status: "WON" },
  });

  return {
    ok: true,
    tenantId: created.tenantId,
    invitationId: created.invitationId,
    invitationUrl: buildInvitationUrl(invitationToken.token),
    expiresAt: invitationToken.expiresAt,
    invoiceNumber: created.invoiceNumber,
    trialDays: isTrial ? trialDays : null,
  };
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { logPlatformEvent } from "@/lib/auth/audit";
import { monthlySeatPrice } from "@/lib/billing/seat-pricing";
import { seatsForNewPeriod } from "@/lib/billing/seat-change";
import { countActiveEmployees } from "@/lib/billing/seat-subscription";

async function requireBillingAdmin() {
  const session = await getSession();
  if (!session || session.kind !== "platform") throw new Error("FORBIDDEN");
  if (!new Set(["SUPER_ADMIN", "BILLING_ADMIN"]).has(session.role)) throw new Error("FORBIDDEN");
  return session;
}

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/** Records the confirmed payment, or confirms the customer's uploaded receipt. */
async function recordPayment(tx: Tx, receiptPaymentId: string | undefined, args: { data: Parameters<Tx["payment"]["create"]>[0]["data"] & { invoiceId?: string | null; paidAt?: Date | string | null; createdById?: string | null } }) {
  if (!receiptPaymentId) return tx.payment.create(args);
  const updated = await tx.payment.updateMany({
    where: { id: receiptPaymentId, status: "PENDING", invoiceId: args.data.invoiceId ?? undefined },
    data: { status: "CONFIRMED", paidAt: args.data.paidAt ?? new Date(), provider: "BANK_TRANSFER", createdById: args.data.createdById ?? null },
  });
  if (updated.count !== 1) throw new Error("RECEIPT_NOT_PENDING");
}

function subscriptionPeriodEnd(start: Date, cycle: "MONTHLY" | "ANNUAL") {
  const end = new Date(start);
  if (cycle === "ANNUAL") end.setUTCFullYear(end.getUTCFullYear() + 1);
  else end.setUTCMonth(end.getUTCMonth() + 1);
  return end;
}

const PaymentMethodSchema = z.enum(["BANK_TRANSFER", "CASH", "MANUAL"]);

export async function markInvoicePaidAndActivateAction(invoiceId: string, paymentMethod: string) {
  return markInvoicePaidAndActivate(invoiceId, paymentMethod);
}

/**
 * Marks an invoice paid and renews the subscription. With `receiptPaymentId`
 * (a transfer receipt the customer uploaded), that pending payment becomes the
 * confirmed payment instead of a new one being recorded.
 */
export async function markInvoicePaidAndActivate(invoiceId: string, paymentMethod: string, receiptPaymentId?: string) {
  const session = await requireBillingAdmin();
  const parsedMethod = PaymentMethodSchema.safeParse(paymentMethod);
  if (!parsedMethod.success) return { ok: false, error: "Unsupported payment method." };

  const invoice = await loadInvoiceWithTenant(invoiceId);
  if (!invoice) return { ok: false, error: "Invoice not found." };
  if (invoice.status === "VOID" || invoice.status === "REFUNDED") {
    return { ok: false, error: "This invoice cannot be paid." };
  }

  const subscription = invoice.tenant.subscription;
  if (!subscription) return { ok: false, error: "Subscription not found." };

  if (invoice.seatAction) {
    return markSeatInvoicePaid(session, invoice, subscription, parsedMethod.data, receiptPaymentId);
  }

  if (invoice.planId && invoice.planId !== subscription.planId) {
    return { ok: false, error: "Invoice plan does not match the tenant's current subscription." };
  }

  const paidAt = invoice.paidAt ?? new Date();
  const periodEnd = subscriptionPeriodEnd(paidAt, subscription.billingCycle);
  // A new period starts: apply a scheduled seat decrease (never below the
  // employees the company has now).
  const newPeriodSeats = invoice.status !== "PAID" && subscription.pendingSeats !== null
    ? seatsForNewPeriod({
        seats: subscription.seats,
        pendingSeats: subscription.pendingSeats,
        activeEmployees: await countActiveEmployees(db, invoice.tenantId),
      })
    : null;

  await db.$transaction(async (tx) => {
    if (invoice.status !== "PAID") {
      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          status: "PAID",
          paidAt,
          paymentMethod: parsedMethod.data,
          billingPeriodStart: paidAt,
          billingPeriodEnd: periodEnd,
        },
      });

      await recordPayment(tx, receiptPaymentId, {
        data: {
          tenantId: invoice.tenantId,
          invoiceId: invoice.id,
          amount: invoice.total,
          currency: invoice.currency,
          provider: parsedMethod.data,
          reference: `MANUAL-${invoice.number}-${Date.now()}`,
          status: "CONFIRMED",
          paidAt,
          createdById: session.sub,
        },
      });
    }

    await tx.subscription.update({
      where: { tenantId: invoice.tenantId },
      data: {
        status: "ACTIVE",
        currentPeriodStart: paidAt,
        currentPeriodEnd: periodEnd,
        trialEndsAt: null,
        graceEndsAt: null,
        ...(newPeriodSeats !== null
          ? { seats: newPeriodSeats, pendingSeats: null, monthlyAmount: monthlySeatPrice(newPeriodSeats) }
          : {}),
      },
    });

    await tx.tenant.update({
      where: { id: invoice.tenantId },
      data: {
        status: "ACTIVE",
        activatedAt: invoice.tenant.activatedAt ?? paidAt,
        suspendedAt: null,
      },
    });
  });

  await logPlatformEvent({
    actorId: session.sub,
    actorEmail: session.email,
    action: "PAYMENT_RECORDED",
    entityType: "Invoice",
    entityId: invoice.id,
    reason: `Paid via ${parsedMethod.data}; subscription activated`,
    afterData: { status: "PAID", subscriptionStatus: "ACTIVE", currentPeriodEnd: periodEnd },
  });
  if (newPeriodSeats !== null) {
    await logPlatformEvent({
      actorId: session.sub,
      actorEmail: session.email,
      action: "SEATS_CHANGED",
      entityType: "Subscription",
      entityId: subscription.id,
      reason: `Scheduled seat decrease applied at new period (invoice ${invoice.number})`,
      beforeData: { seats: subscription.seats, pendingSeats: subscription.pendingSeats },
      afterData: { seats: newPeriodSeats },
    });
  }

  revalidatePath("/admin/invoices");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/subscriptions");
  revalidatePath(`/admin/tenants/${invoice.tenantId}`);
  revalidatePath("/admin/tenants");
  revalidatePath("/admin");
  return { ok: true };
}

type InvoiceWithTenant = NonNullable<Awaited<ReturnType<typeof loadInvoiceWithTenant>>>;
type SubscriptionRow = NonNullable<InvoiceWithTenant["tenant"]["subscription"]>;

function loadInvoiceWithTenant(invoiceId: string) {
  return db.invoice.findUnique({
    where: { id: invoiceId },
    include: { tenant: { include: { subscription: true } } },
  });
}

/**
 * Paying a per-employee invoice created from the tenant billing page (or
 * from a paid signup):
 * - START: switch to the invoice's plan with invoice.seats, start a new
 *   monthly period from the payment date, activate the tenant.
 * - INCREASE: raise seats for the current period only; the period, plan
 *   and status stay as they are.
 */
async function markSeatInvoicePaid(
  session: Awaited<ReturnType<typeof requireBillingAdmin>>,
  invoice: InvoiceWithTenant,
  subscription: SubscriptionRow,
  method: z.infer<typeof PaymentMethodSchema>,
  receiptPaymentId?: string,
) {
  if (invoice.status === "PAID") return { ok: false, error: "This seat invoice is already paid." };
  const seats = invoice.seats;
  if (!seats || seats < 1 || !invoice.planId) return { ok: false, error: "Seat invoice is missing its seat count or plan." };

  const paidAt = new Date();
  const before = {
    planId: subscription.planId,
    seats: subscription.seats,
    pendingSeats: subscription.pendingSeats,
    status: subscription.status,
    monthlyAmount: subscription.monthlyAmount,
  };

  if (invoice.seatAction === "INCREASE") {
    const samePeriod =
      !!invoice.billingPeriodEnd &&
      !!subscription.currentPeriodEnd &&
      invoice.billingPeriodEnd.getTime() === subscription.currentPeriodEnd.getTime();
    if (subscription.status !== "ACTIVE" || !samePeriod || invoice.planId !== subscription.planId) {
      return {
        ok: false,
        error: "The subscription period or plan changed since this seat increase was requested. Void this invoice and ask the company to request seats again.",
      };
    }
    if (subscription.seats !== null && seats <= subscription.seats) {
      return { ok: false, error: "The subscription already has at least this many seats. Void this invoice." };
    }

    const monthlyAmount = monthlySeatPrice(seats);
    await db.$transaction(async (tx) => {
      await tx.invoice.update({ where: { id: invoice.id }, data: { status: "PAID", paidAt, paymentMethod: method } });
      await recordPayment(tx, receiptPaymentId, {
        data: {
          tenantId: invoice.tenantId,
          invoiceId: invoice.id,
          amount: invoice.total,
          currency: invoice.currency,
          provider: method,
          reference: `MANUAL-${invoice.number}-${Date.now()}`,
          status: "CONFIRMED",
          paidAt,
          createdById: session.sub,
        },
      });
      await tx.subscription.update({
        where: { tenantId: invoice.tenantId },
        data: { seats, pendingSeats: null, monthlyAmount },
      });
      await tx.billingEvent.create({
        data: { tenantId: invoice.tenantId, eventType: "SEATS_CHANGED", payload: JSON.stringify({ invoiceId: invoice.id, fromSeats: subscription.seats, toSeats: seats }) },
      });
    });

    await logPlatformEvent({
      actorId: session.sub,
      actorEmail: session.email,
      action: "PAYMENT_RECORDED",
      entityType: "Invoice",
      entityId: invoice.id,
      reason: `Paid via ${method}; seats increased to ${seats}`,
      beforeData: before,
      afterData: { status: "PAID", seats, monthlyAmount },
    });
  } else if (invoice.seatAction === "START") {
    const plan = await db.plan.findUnique({ where: { id: invoice.planId } });
    if (!plan) return { ok: false, error: "Invoice plan not found." };
    const periodEnd = subscriptionPeriodEnd(paidAt, "MONTHLY");
    const monthlyAmount = monthlySeatPrice(seats);

    await db.$transaction(async (tx) => {
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: "PAID", paidAt, paymentMethod: method, billingPeriodStart: paidAt, billingPeriodEnd: periodEnd },
      });
      await recordPayment(tx, receiptPaymentId, {
        data: {
          tenantId: invoice.tenantId,
          invoiceId: invoice.id,
          amount: invoice.total,
          currency: invoice.currency,
          provider: method,
          reference: `MANUAL-${invoice.number}-${Date.now()}`,
          status: "CONFIRMED",
          paidAt,
          createdById: session.sub,
        },
      });
      await tx.subscription.update({
        where: { tenantId: invoice.tenantId },
        data: {
          planId: plan.id,
          seats,
          pendingSeats: null,
          billingCycle: "MONTHLY",
          monthlyAmount,
          annualAmount: 0,
          currency: plan.currency,
          status: "ACTIVE",
          currentPeriodStart: paidAt,
          currentPeriodEnd: periodEnd,
          trialEndsAt: null,
          graceEndsAt: null,
        },
      });
      await tx.tenant.update({
        where: { id: invoice.tenantId },
        data: { status: "ACTIVE", activatedAt: invoice.tenant.activatedAt ?? paidAt, suspendedAt: null, billingCycle: "MONTHLY" },
      });
      await tx.billingEvent.create({
        data: { tenantId: invoice.tenantId, eventType: "SEATS_CHANGED", payload: JSON.stringify({ invoiceId: invoice.id, fromSeats: subscription.seats, toSeats: seats, planId: plan.id }) },
      });
    });

    await logPlatformEvent({
      actorId: session.sub,
      actorEmail: session.email,
      action: "PAYMENT_RECORDED",
      entityType: "Invoice",
      entityId: invoice.id,
      reason: `Paid via ${method}; per-employee subscription activated with ${seats} seats`,
      beforeData: before,
      afterData: { status: "PAID", subscriptionStatus: "ACTIVE", planId: plan.id, seats, monthlyAmount, currentPeriodEnd: periodEnd },
    });
  } else {
    return { ok: false, error: "Unknown seat invoice type." };
  }

  revalidatePath("/admin/invoices");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/subscriptions");
  revalidatePath(`/admin/tenants/${invoice.tenantId}`);
  revalidatePath("/admin/tenants");
  revalidatePath("/admin");
  return { ok: true };
}

export async function activatePaidTenantAction(tenantId: string) {
  const session = await requireBillingAdmin();
  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    include: { subscription: true },
  });
  if (!tenant || !tenant.subscription) return { ok: false, error: "Tenant or subscription not found." };

  const paidInvoice = await db.invoice.findFirst({
    where: {
      tenantId,
      status: "PAID",
      AND: [
        { OR: [{ planId: tenant.subscription.planId }, { planId: null }] },
        // A prorated seat increase never starts a new period.
        { OR: [{ seatAction: null }, { seatAction: "START" }] },
      ],
    },
    orderBy: { paidAt: "desc" },
  });
  if (!paidInvoice) {
    return { ok: false, error: "A paid invoice is required before activating a paid subscription." };
  }

  const periodStart = paidInvoice.paidAt ?? new Date();
  const periodEnd = subscriptionPeriodEnd(periodStart, tenant.subscription.billingCycle);

  await db.$transaction([
    db.subscription.update({
      where: { tenantId },
      data: {
        status: "ACTIVE",
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        trialEndsAt: null,
        graceEndsAt: null,
      },
    }),
    db.tenant.update({
      where: { id: tenantId },
      data: { status: "ACTIVE", activatedAt: tenant.activatedAt ?? periodStart, suspendedAt: null },
    }),
  ]);

  await logPlatformEvent({
    actorId: session.sub,
    actorEmail: session.email,
    action: "SUBSCRIPTION_ACTIVATED",
    entityType: "Tenant",
    entityId: tenantId,
    reason: `Activated from paid invoice ${paidInvoice.number}`,
    afterData: { status: "ACTIVE", currentPeriodEnd: periodEnd },
  });

  revalidatePath(`/admin/tenants/${tenantId}`);
  revalidatePath("/admin/tenants");
  revalidatePath("/admin/subscriptions");
  revalidatePath("/admin");
  return { ok: true };
}

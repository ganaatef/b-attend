"use server";

/**
 * Company owner: request more or fewer paid employees (seats).
 *
 * - Increase during a paid period: a pending invoice for the prorated
 *   difference; seats go up when the platform admin marks it paid.
 * - Decrease: scheduled for the next period, no refund.
 * - Trial / expired / unpaid: a pending invoice for the first full month on
 *   per-employee pricing; activated when the platform admin marks it paid.
 *
 * Uses getSessionAllowInactive() like the billing page itself, so an owner
 * whose trial ended can still subscribe. Only COMPANY_OWNER may act, and all
 * reads and writes are scoped to the session's own tenant id.
 */
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";

import { db } from "@/lib/db";
import { getSessionAllowInactive } from "@/lib/auth/session";
import { logTenantEvent } from "@/lib/auth/audit";
import { planSeatChange, type SeatChangeErrorCode } from "@/lib/billing/seat-change";
import { getSeatPlan, loadSeatChangeContext, nextInvoiceNumber } from "@/lib/billing/seat-subscription";

export type SeatRequestErrorCode = SeatChangeErrorCode | "FORBIDDEN" | "NO_SEAT_PLAN" | "FAILED";

export type SeatRequestState =
  | { ok: false; code?: SeatRequestErrorCode }
  | {
      ok: true;
      result: "invoice" | "applied" | "scheduled" | "cancelled";
      seats: number;
      invoiceNumber?: string;
      amountDue?: number;
      effectiveAt?: string;
    };

const SeatsSchema = z.coerce.number().int();
const INVOICE_DUE_DAYS = 3;

type Outcome =
  | { ok: false; code: SeatRequestErrorCode }
  | {
      ok: true;
      state: Extract<SeatRequestState, { ok: true }>;
      audit: { action: string; entityType: string; entityId: string; before: unknown; after: unknown };
    };

export async function requestSeatChangeAction(_prev: SeatRequestState, formData: FormData): Promise<SeatRequestState> {
  const session = await getSessionAllowInactive();
  if (!session || session.kind !== "tenant" || !session.tenantId || session.role !== "COMPANY_OWNER") {
    return { ok: false, code: "FORBIDDEN" };
  }
  const tenantId = session.tenantId;

  const parsed = SeatsSchema.safeParse(formData.get("seats"));
  if (!parsed.success) return { ok: false, code: "INVALID_SEATS" };
  const requestedSeats = parsed.data;
  const now = new Date();

  let outcome: Outcome;
  try {
    outcome = await db.$transaction(async (tx): Promise<Outcome> => {
      const loaded = await loadSeatChangeContext(tx, tenantId, now);
      if (!loaded || !loaded.subscription) return { ok: false, code: "CLOSED" };
      const decision = planSeatChange(loaded.context, requestedSeats);
      if (decision.kind === "error") return { ok: false, code: decision.code };

      const sub = loaded.subscription;
      const before = { seats: sub.seats, pendingSeats: sub.pendingSeats, planId: sub.planId, monthlyAmount: sub.monthlyAmount };

      if (decision.kind === "start" || decision.kind === "increase") {
        const seatPlan = decision.kind === "start" ? await getSeatPlan(tx) : sub.plan;
        if (!seatPlan || (decision.kind === "start" && !seatPlan.isActive)) return { ok: false, code: "NO_SEAT_PLAN" };

        const number = await nextInvoiceNumber(tx, loaded.tenant);
        const notes = decision.kind === "start"
          ? `Per-employee subscription: ${decision.seats} employees, first month.`
          : `Seat increase ${sub.seats} → ${decision.seats}: prorated for ${decision.proration.daysRemaining} of ${decision.proration.daysInPeriod} days (monthly ${decision.proration.currentMonthly} → ${decision.proration.newMonthly}).`;
        const invoice = await tx.invoice.create({
          data: {
            tenantId,
            subscriptionId: sub.id,
            planId: seatPlan.id,
            number,
            billingPeriodStart: decision.kind === "increase" ? now : null,
            billingPeriodEnd: decision.kind === "increase" ? decision.periodEnd : null,
            subtotal: decision.amountDue,
            discount: 0,
            tax: 0,
            total: decision.amountDue,
            currency: seatPlan.currency,
            status: "PENDING_PAYMENT",
            dueDate: new Date(now.getTime() + INVOICE_DUE_DAYS * 24 * 60 * 60 * 1000),
            notes,
            seats: decision.seats,
            seatAction: decision.kind === "start" ? "START" : "INCREASE",
          },
        });
        // A new target replaces any scheduled decrease.
        if (sub.pendingSeats !== null) {
          await tx.subscription.update({ where: { tenantId }, data: { pendingSeats: null } });
        }
        await tx.billingEvent.create({
          data: {
            tenantId,
            eventType: "SEAT_CHANGE_REQUESTED",
            payload: JSON.stringify({ invoiceId: invoice.id, number, seatAction: invoice.seatAction, fromSeats: sub.seats, toSeats: decision.seats, amountDue: decision.amountDue }),
          },
        });
        return {
          ok: true,
          state: { ok: true, result: "invoice", seats: decision.seats, invoiceNumber: number, amountDue: decision.amountDue },
          audit: {
            action: "SEAT_CHANGE_REQUESTED",
            entityType: "Invoice",
            entityId: invoice.id,
            before,
            after: { requestedSeats: decision.seats, invoiceNumber: number, amountDue: decision.amountDue, seatAction: invoice.seatAction },
          },
        };
      }

      if (decision.kind === "increase_now") {
        // Both counts are inside the monthly minimum, so nothing is owed.
        await tx.subscription.update({
          where: { tenantId },
          data: { seats: decision.seats, pendingSeats: null, monthlyAmount: decision.newMonthly },
        });
        await tx.billingEvent.create({
          data: { tenantId, eventType: "SEATS_CHANGED", payload: JSON.stringify({ fromSeats: sub.seats, toSeats: decision.seats, amountDue: 0 }) },
        });
        return {
          ok: true,
          state: { ok: true, result: "applied", seats: decision.seats },
          audit: { action: "SEATS_CHANGED", entityType: "Subscription", entityId: sub.id, before, after: { seats: decision.seats, monthlyAmount: decision.newMonthly } },
        };
      }

      if (decision.kind === "decrease") {
        await tx.subscription.update({ where: { tenantId }, data: { pendingSeats: decision.seats } });
        await tx.billingEvent.create({
          data: { tenantId, eventType: "SEAT_DECREASE_SCHEDULED", payload: JSON.stringify({ fromSeats: sub.seats, toSeats: decision.seats, effectiveAt: decision.effectiveAt }) },
        });
        return {
          ok: true,
          state: { ok: true, result: "scheduled", seats: decision.seats, effectiveAt: decision.effectiveAt.toISOString() },
          audit: { action: "SEAT_DECREASE_SCHEDULED", entityType: "Subscription", entityId: sub.id, before, after: { pendingSeats: decision.seats, effectiveAt: decision.effectiveAt } },
        };
      }

      // cancel_decrease
      await tx.subscription.update({ where: { tenantId }, data: { pendingSeats: null } });
      await tx.billingEvent.create({
        data: { tenantId, eventType: "SEAT_DECREASE_CANCELLED", payload: JSON.stringify({ seats: decision.seats }) },
      });
      return {
        ok: true,
        state: { ok: true, result: "cancelled", seats: decision.seats },
        audit: { action: "SEAT_DECREASE_CANCELLED", entityType: "Subscription", entityId: sub.id, before, after: { pendingSeats: null } },
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    console.error("[billing] seat change request failed:", error);
    return { ok: false, code: "FAILED" };
  }

  if (!outcome.ok) return { ok: false, code: outcome.code };

  await logTenantEvent({
    companyId: tenantId,
    actorId: session.sub,
    actorEmail: session.email,
    action: outcome.audit.action,
    entityType: outcome.audit.entityType,
    entityId: outcome.audit.entityId,
    beforeData: outcome.audit.before,
    afterData: outcome.audit.after,
  });

  revalidatePath("/billing");
  return outcome.state;
}

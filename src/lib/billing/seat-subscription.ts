/**
 * Database helpers for per-employee (seat) subscriptions. Server-only.
 * Every query is scoped to one tenant id.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { SEAT_PLAN_SLUG } from "./seat-pricing";
import { OPEN_INVOICE_STATUSES, type SeatChangeContext } from "./seat-change";

type Client = Prisma.TransactionClient | PrismaClient;

export async function getSeatPlan(client: Client) {
  return client.plan.findUnique({ where: { slug: SEAT_PLAN_SLUG } });
}

export async function countActiveEmployees(client: Client, tenantId: string) {
  // The archive is free: people who left keep their file but take no seat.
  return client.employee.count({ where: { companyId: tenantId, deletedAt: null, status: { not: "LEFT" } } });
}

export async function findOpenSeatInvoice(client: Client, tenantId: string) {
  return client.invoice.findFirst({
    where: { tenantId, seatAction: { not: null }, status: { in: [...OPEN_INVOICE_STATUSES] } },
    orderBy: { createdAt: "desc" },
  });
}

/** Same numbering scheme as admin-created invoices: INV-<SLUG>-<NNN>. */
export async function nextInvoiceNumber(client: Client, tenant: { id: string; slug: string }) {
  const count = await client.invoice.count({ where: { tenantId: tenant.id } });
  return `INV-${tenant.slug.toUpperCase()}-${String(count + 1).padStart(3, "0")}`;
}

/** Everything the seat-change rules need, read fresh for one tenant. */
export async function loadSeatChangeContext(client: Client, tenantId: string, now = new Date()) {
  const tenant = await client.tenant.findUnique({
    where: { id: tenantId },
    include: { subscription: { include: { plan: true } } },
  });
  if (!tenant) return null;

  const [activeEmployees, openSeatInvoice] = await Promise.all([
    countActiveEmployees(client, tenantId),
    findOpenSeatInvoice(client, tenantId),
  ]);

  const sub = tenant.subscription;
  const context: SeatChangeContext = {
    tenantStatus: tenant.deletedAt ? "CANCELLED" : tenant.status,
    subscription: sub
      ? {
          status: sub.status,
          seats: sub.seats,
          pendingSeats: sub.pendingSeats,
          currentPeriodStart: sub.currentPeriodStart,
          currentPeriodEnd: sub.currentPeriodEnd,
          isSeatPlan: sub.plan.slug === SEAT_PLAN_SLUG,
          isTrialPlan: sub.plan.isTrial,
        }
      : null,
    activeEmployees,
    hasOpenSeatInvoice: !!openSeatInvoice,
    now,
  };

  return { tenant, subscription: sub, context, activeEmployees, openSeatInvoice };
}

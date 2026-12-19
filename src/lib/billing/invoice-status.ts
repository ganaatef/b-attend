/**
 * Effective invoice status.
 *
 * Nothing flips an unpaid invoice to OVERDUE in the database (there is no
 * scheduler), so the status is derived whenever invoices are read: an issued
 * or pending-payment invoice whose due day has passed counts as OVERDUE.
 * The due day itself still counts as on time.
 *
 * Pure module (Prisma types only): safe for server pages, actions and tests.
 */
import type { InvoiceStatus, Prisma } from "@prisma/client";

/** Unpaid statuses that turn overdue once the due day has passed. DRAFT is not sent yet. */
export const OVERDUE_ELIGIBLE_STATUSES = ["ISSUED", "PENDING_PAYMENT"] as const satisfies readonly InvoiceStatus[];

/** Statuses that still wait for money. */
export const OUTSTANDING_INVOICE_STATUSES = ["ISSUED", "PENDING_PAYMENT", "OVERDUE"] as const satisfies readonly InvoiceStatus[];

/** Start of the current UTC day: an invoice due before this is overdue. */
export function overdueCutoff(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function isInvoiceOverdue(
  invoice: { status: string; dueDate: Date | string | null },
  now: Date = new Date(),
): boolean {
  if (invoice.status === "OVERDUE") return true;
  if (!(OVERDUE_ELIGIBLE_STATUSES as readonly string[]).includes(invoice.status)) return false;
  if (!invoice.dueDate) return false;
  const due = invoice.dueDate instanceof Date ? invoice.dueDate : new Date(invoice.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < overdueCutoff(now).getTime();
}

/** The status to show and count: OVERDUE when the due day has passed, else the stored one. */
export function effectiveInvoiceStatus<S extends string>(
  invoice: { status: S; dueDate: Date | string | null },
  now: Date = new Date(),
): S | "OVERDUE" {
  return isInvoiceOverdue(invoice, now) ? "OVERDUE" : invoice.status;
}

/** Prisma filter for invoices that are overdue (stored or derived). */
export function overdueInvoiceWhere(now: Date = new Date()): Prisma.InvoiceWhereInput {
  return {
    OR: [
      { status: "OVERDUE" },
      { status: { in: [...OVERDUE_ELIGIBLE_STATUSES] }, dueDate: { lt: overdueCutoff(now) } },
    ],
  };
}

/** Prisma filter for unpaid invoices that are not overdue yet, for one stored status. */
function notYetOverdueWhere(status: (typeof OVERDUE_ELIGIBLE_STATUSES)[number], now: Date): Prisma.InvoiceWhereInput {
  return { status, OR: [{ dueDate: null }, { dueDate: { gte: overdueCutoff(now) } }] };
}

/**
 * Prisma filter for an invoice list filtered by the status the user sees.
 * Returns null for an unknown status so callers can ignore it.
 */
export function invoiceStatusFilterWhere(status: string | null | undefined, now: Date = new Date()): Prisma.InvoiceWhereInput | null {
  if (!status) return {};
  switch (status) {
    case "OVERDUE":
      return overdueInvoiceWhere(now);
    case "ISSUED":
    case "PENDING_PAYMENT":
      return notYetOverdueWhere(status, now);
    case "DRAFT":
    case "PAID":
    case "VOID":
    case "REFUNDED":
      return { status };
    default:
      return null;
  }
}

/** Prisma filter for pending-payment invoices that are not overdue yet. */
export function pendingNotOverdueWhere(now: Date = new Date()): Prisma.InvoiceWhereInput {
  return notYetOverdueWhere("PENDING_PAYMENT", now);
}

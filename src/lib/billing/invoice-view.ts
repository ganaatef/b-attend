/**
 * Pure helpers for the printable invoice page.
 */
import { DEFAULT_TIME_ZONE, safeTimeZone } from "@/lib/utils";

/** A calendar date in the given zone (Cairo by default), with Latin digits in both languages. */
export function formatInvoiceDate(value: Date | string | null | undefined, locale: string, timeZone: string = DEFAULT_TIME_ZONE): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale.startsWith("ar") ? "ar-EG-u-nu-latn" : "en-GB", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: safeTimeZone(timeZone),
  }).format(date);
}

export type InvoiceLineInput = {
  seats: number | null;
  seatAction: string | null;
  planName: string | null;
};

/** One readable line describing what the invoice charges for. */
export function invoiceLineDescription(
  invoice: InvoiceLineInput,
  labels: { seats: (count: number) => string; seatIncrease: (count: number) => string; plan: (name: string) => string; fallback: string },
): string {
  if (invoice.seats && invoice.seatAction === "INCREASE") return labels.seatIncrease(invoice.seats);
  if (invoice.seats) return labels.seats(invoice.seats);
  if (invoice.planName) return labels.plan(invoice.planName);
  return labels.fallback;
}

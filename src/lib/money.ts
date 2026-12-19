/**
 * Money display helpers shared by server and client components.
 *
 * Amounts are whole currency units (Int columns). Digits stay Latin in both
 * languages, like formatNumber. Only the currency label is localised: the
 * Arabic UI shows "ج.م" for Egyptian pounds; English keeps the ISO code.
 */
import { formatNumber } from "@/lib/utils";

const ARABIC_CURRENCY_LABELS: Record<string, string> = {
  EGP: "ج.م",
};

function isArabic(locale: string | null | undefined): boolean {
  return typeof locale === "string" && locale.toLowerCase().startsWith("ar");
}

/** Label shown next to an amount: "ج.م" in Arabic for EGP, otherwise the code. */
export function currencyLabel(currency: string | null | undefined, locale?: string | null): string {
  const code = (currency || "EGP").toUpperCase();
  if (isArabic(locale)) return ARABIC_CURRENCY_LABELS[code] ?? code;
  return code;
}

/** "1,200 EGP" in English, "1,200 ج.م" in Arabic. */
export function formatMoney(amount: number, currency?: string | null, locale?: string | null): string {
  return `${formatNumber(amount)} ${currencyLabel(currency, locale)}`;
}

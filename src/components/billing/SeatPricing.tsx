"use client";

/**
 * Per-employee pricing UI: the bracket table, a breakdown for one employee
 * count, and a small calculator. All numbers come from SEAT_PRICING.
 */
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatNumber } from "@/lib/utils";
import {
  MAX_SEATS,
  MIN_SEATS,
  SEAT_PLAN_SLUG,
  SEAT_PRICING,
  quoteSeats,
  seatsCoveredByMinimum,
} from "@/lib/billing/seat-pricing";

export function clampSeats(value: number): number {
  if (!Number.isFinite(value)) return MIN_SEATS;
  return Math.min(MAX_SEATS, Math.max(MIN_SEATS, Math.floor(value)));
}

/** The brackets and the monthly minimum. */
export function SeatPricingTiers() {
  const t = useTranslations("seatPricing");
  const rows = SEAT_PRICING.tiers.map((tier, index) => {
    const previous = index > 0 ? SEAT_PRICING.tiers[index - 1].upTo : 0;
    return { from: (previous ?? 0) + 1, to: tier.upTo, unitPrice: tier.unitPrice };
  });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        {rows.map((row) => (
          <div key={row.from} className="rounded-lg border border-border bg-card p-4 text-center">
            <p className="text-xs font-medium text-muted-foreground">
              {row.to === null
                ? t("tierFrom", { from: formatNumber(row.from) })
                : t("tierRange", { from: formatNumber(row.from), to: formatNumber(row.to) })}
            </p>
            <p className="mt-2 text-2xl font-bold text-foreground">
              {formatNumber(row.unitPrice)} <span className="text-sm font-normal text-muted-foreground">{t("currency")}</span>
            </p>
            <p className="text-xs text-muted-foreground">{t("perEmployeePerMonth")}</p>
          </div>
        ))}
      </div>
      <p className="text-center text-xs text-muted-foreground">
        {t("minimumNote", { amount: formatNumber(SEAT_PRICING.minimumMonthly), seats: formatNumber(seatsCoveredByMinimum()) })}
      </p>
      <p className="text-center text-xs text-muted-foreground">{t("graduatedNote")}</p>
    </div>
  );
}

/** Per-bracket breakdown and monthly total for one employee count. */
export function SeatQuoteBreakdown({ seats }: { seats: number }) {
  const t = useTranslations("seatPricing");
  const quote = quoteSeats(clampSeats(seats));
  return (
    <div className="space-y-1.5 text-sm">
      {quote.lines.map((line) => (
        <div key={line.from} className="flex items-center justify-between gap-3 text-muted-foreground">
          <span>
            {line.to === null
              ? t("tierFrom", { from: formatNumber(line.from) })
              : t("tierRange", { from: formatNumber(line.from), to: formatNumber(line.to) })}
            {": "}
            {t("lineFormula", { seats: formatNumber(line.seats), price: formatNumber(line.unitPrice) })}
          </span>
          <span className="tabular-nums">{formatNumber(line.amount)} {t("currency")}</span>
        </div>
      ))}
      {quote.minimumApplied ? (
        <p className="text-xs text-muted-foreground">{t("minimumApplied", { amount: formatNumber(quote.minimumMonthly) })}</p>
      ) : null}
      <div className="flex items-center justify-between border-t border-border pt-2 font-semibold text-foreground">
        <span>{t("monthlyTotal")}</span>
        <span className="tabular-nums">{formatNumber(quote.monthlyTotal)} {t("currency")} {t("perMonth")}</span>
      </div>
    </div>
  );
}

/** Employee count in, monthly price out. */
export function SeatPriceCalculator({ initialSeats = 30, showSignupLink = true }: { initialSeats?: number; showSignupLink?: boolean }) {
  const t = useTranslations("seatPricing");
  const [raw, setRaw] = useState(String(initialSeats));
  const seats = clampSeats(Number(raw));

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold text-foreground">{t("calculatorTitle")}</h3>
      <div className="mt-3 max-w-xs">
        <Label htmlFor="seat-calculator">{t("employeesLabel")}</Label>
        <Input
          id="seat-calculator"
          type="number"
          inputMode="numeric"
          min={MIN_SEATS}
          max={MAX_SEATS}
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
        />
      </div>
      <div className="mt-4">
        <SeatQuoteBreakdown seats={seats} />
      </div>
      {showSignupLink ? (
        <Link
          href={`/signup?plan=${SEAT_PLAN_SLUG}&employees=${seats}`}
          className="mt-4 inline-flex w-full items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 sm:w-auto"
        >
          {t("subscribeFor", { count: formatNumber(seats) })}
        </Link>
      ) : null}
    </div>
  );
}

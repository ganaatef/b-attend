"use client";

/**
 * Per-employee pricing UI: the bracket table, a breakdown for one employee
 * count, and a small calculator. All numbers come from SEAT_PRICING.
 */
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Calculator } from "lucide-react";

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
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        {rows.map((row, index) => (
          <div
            key={row.from}
            className="ba-surface ba-gradient-border ba-hover-lift relative flex flex-col border-transparent items-center rounded-2xl px-5 pb-5 pt-6 text-center"
          >
            <p className="rounded-full bg-brand-accent/10 px-3 py-1 text-xs font-semibold text-[#0b5cab]">
              {row.to === null
                ? t("tierFrom", { from: formatNumber(row.from) })
                : t("tierRange", { from: formatNumber(row.from), to: formatNumber(row.to) })}
            </p>
            <p className="mt-4 flex items-baseline justify-center gap-1.5">
              <span className="ba-gradient-text--brand text-5xl font-bold leading-none tracking-tight">{formatNumber(row.unitPrice)}</span>
              <span className="text-sm font-semibold text-muted-foreground">{t("currency")}</span>
            </p>
            <p className="mt-2 text-xs text-muted-foreground">{t("perEmployeePerMonth")}</p>
            <span aria-hidden="true" className="mt-5 flex h-6 items-end gap-1">
              {rows.map((_, bar) => (
                <span
                  key={bar}
                  className={bar <= index ? "w-2 rounded-sm bg-gradient-to-t from-[#1e88e5] to-[#22d3ee]" : "w-2 rounded-sm bg-muted"}
                  style={{ height: `${(bar + 1) * 33}%` }}
                />
              ))}
            </span>
          </div>
        ))}
      </div>
      <div className="mx-auto max-w-3xl space-y-1.5 text-center">
        <p className="text-sm font-medium text-foreground/80">
          {t("minimumNote", { amount: formatNumber(SEAT_PRICING.minimumMonthly), seats: formatNumber(seatsCoveredByMinimum()) })}
        </p>
        <p className="text-xs text-muted-foreground">{t("graduatedNote")}</p>
      </div>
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
    <div className="ba-surface rounded-2xl p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0b2545] to-[#1e88e5] text-white shadow-lg shadow-sky-700/25">
          <Calculator className="h-5 w-5" />
        </span>
        <h3 className="text-base font-bold text-foreground">{t("calculatorTitle")}</h3>
      </div>
      <div className="mt-5 max-w-xs">
        <Label htmlFor="seat-calculator">{t("employeesLabel")}</Label>
        <Input
          id="seat-calculator"
          type="number"
          inputMode="numeric"
          min={MIN_SEATS}
          max={MAX_SEATS}
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
          className="mt-1.5 h-11 text-base"
        />
      </div>
      <div className="mt-5 rounded-xl bg-muted/50 p-4">
        <SeatQuoteBreakdown seats={seats} />
      </div>
      {showSignupLink ? (
        <Link
          href={`/signup?plan=${SEAT_PLAN_SLUG}&employees=${seats}`}
          className="ba-btn-glow mt-5 inline-flex w-full items-center justify-center rounded-xl px-5 py-3 text-sm font-bold sm:w-auto"
        >
          {t("subscribeFor", { count: formatNumber(seats) })}
        </Link>
      ) : null}
    </div>
  );
}

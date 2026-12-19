"use client";

/**
 * Billing page panel: paid employees (seats) and the owner's request to
 * change them. The preview uses the same rules as the server action; the
 * server re-checks everything before writing.
 */
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SeatQuoteBreakdown } from "@/components/billing/SeatPricing";
import { MAX_SEATS, MIN_SEATS } from "@/lib/billing/seat-pricing";
import { getSeatChangeMode, planSeatChange, type SeatChangeContext } from "@/lib/billing/seat-change";
import { formatNumber } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import { requestSeatChangeAction, type SeatRequestState } from "./actions";

export type SeatPanelProps = {
  tenantStatus: string;
  subscription: {
    status: string;
    seats: number | null;
    pendingSeats: number | null;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    isSeatPlan: boolean;
    isTrialPlan: boolean;
    monthlyAmount: number;
    currency: string;
  } | null;
  activeEmployees: number;
  openInvoice: { number: string; total: number; currency: string; seats: number | null } | null;
};

const initialState: SeatRequestState = { ok: false };

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  const t = useTranslations("billing");
  return (
    <Button type="submit" size="sm" disabled={pending}>
      {pending ? <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> {t("seatSubmitting")}</> : label}
    </Button>
  );
}

export function SeatPanel(props: SeatPanelProps) {
  const t = useTranslations("billing");
  const locale = useLocale();
  const [state, formAction] = useActionState(requestSeatChangeAction, initialState);
  const sub = props.subscription;
  const [raw, setRaw] = useState(String(sub?.seats ?? Math.max(MIN_SEATS, props.activeEmployees)));
  const [touched, setTouched] = useState(false);

  const formatDate = (iso: string) => new Date(iso).toLocaleDateString(locale);
  const money = (amount: number) => formatMoney(amount, "EGP", locale);

  const context: SeatChangeContext = {
    tenantStatus: props.tenantStatus,
    subscription: sub
      ? {
          status: sub.status,
          seats: sub.seats,
          pendingSeats: sub.pendingSeats,
          currentPeriodStart: sub.currentPeriodStart ? new Date(sub.currentPeriodStart) : null,
          currentPeriodEnd: sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null,
          isSeatPlan: sub.isSeatPlan,
          isTrialPlan: sub.isTrialPlan,
        }
      : null,
    activeEmployees: props.activeEmployees,
    hasOpenSeatInvoice: !!props.openInvoice,
    // Only used for the live preview after the owner edits the number.
    now: new Date(),
  };
  const mode = getSeatChangeMode(context);
  const requested = Number(raw);
  const decision = touched ? planSeatChange(context, requested) : null;

  function preview() {
    if (!decision) return null;
    switch (decision.kind) {
      case "error":
        return <p className="text-xs text-destructive">{t(`seatErrors.${decision.code}`, { employees: props.activeEmployees })}</p>;
      case "start":
        return <p className="text-xs text-muted-foreground">{t("seatPreviewStart", { amount: money(decision.amountDue) })}</p>;
      case "increase":
        return (
          <p className="text-xs text-muted-foreground">
            {t("seatPreviewIncrease", {
              amount: money(decision.amountDue),
              days: decision.proration.daysRemaining,
              total: decision.proration.daysInPeriod,
              monthly: money(decision.newMonthly),
            })}
          </p>
        );
      case "increase_now":
        return <p className="text-xs text-muted-foreground">{t("seatPreviewIncreaseNow")}</p>;
      case "decrease":
        return (
          <p className="text-xs text-muted-foreground">
            {t("seatPreviewDecrease", { date: formatDate(decision.effectiveAt.toISOString()), seats: decision.seats, monthly: money(decision.newMonthly) })}
          </p>
        );
      case "cancel_decrease":
        return <p className="text-xs text-muted-foreground">{t("seatPreviewCancelDecrease", { seats: decision.seats })}</p>;
    }
  }

  function result() {
    if (!state.ok) {
      return state.code ? <p className="text-xs text-destructive">{t(`seatErrors.${state.code}`, { employees: props.activeEmployees })}</p> : null;
    }
    switch (state.result) {
      case "invoice":
        return <p className="text-xs text-brand-success">{t("seatResultInvoice", { number: state.invoiceNumber ?? "", amount: money(state.amountDue ?? 0) })}</p>;
      case "applied":
        return <p className="text-xs text-brand-success">{t("seatResultApplied", { seats: state.seats })}</p>;
      case "scheduled":
        return <p className="text-xs text-brand-success">{t("seatResultScheduled", { seats: state.seats, date: state.effectiveAt ? formatDate(state.effectiveAt) : "" })}</p>;
      case "cancelled":
        return <p className="text-xs text-brand-success">{t("seatResultCancelled")}</p>;
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={t("seatPaidEmployees")} value={sub?.seats !== null && sub?.seats !== undefined ? formatNumber(sub.seats) : "—"} />
        <Stat label={t("seatEmployeesInUse")} value={formatNumber(props.activeEmployees)} />
        <Stat label={t("seatMonthlyPrice")} value={sub?.isSeatPlan && sub.seats !== null ? money(sub.monthlyAmount) : "—"} />
      </div>

      {sub?.pendingSeats !== null && sub?.pendingSeats !== undefined && sub.currentPeriodEnd ? (
        <p className="rounded-md border border-border bg-muted/40 p-2 text-xs text-muted-foreground">
          {t("seatPendingDecrease", { seats: sub.pendingSeats, date: formatDate(sub.currentPeriodEnd) })}
        </p>
      ) : null}

      {props.openInvoice ? (
        <p className="rounded-md border border-amber-300 bg-amber-50/40 p-2 text-xs text-amber-900">
          {t("seatOpenInvoice", {
            number: props.openInvoice.number,
            seats: props.openInvoice.seats ?? 0,
            amount: formatMoney(props.openInvoice.total, props.openInvoice.currency, locale),
          })}
        </p>
      ) : null}

      {mode === "legacy" || mode === "closed" ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">{mode === "legacy" ? t("seatLegacyPlan") : t("seatClosed")}</p>
          <Link href="/support" className="text-xs font-medium text-brand-accent hover:underline">{t("contactBillingBtn")}</Link>
        </div>
      ) : props.openInvoice ? null : (
        <form action={formAction} className="space-y-3">
          <div className="max-w-xs">
            <Label htmlFor="seats">{mode === "change" ? t("seatChangeLabel") : t("seatStartLabel")}</Label>
            <Input
              id="seats"
              name="seats"
              type="number"
              inputMode="numeric"
              min={Math.max(MIN_SEATS, props.activeEmployees)}
              max={MAX_SEATS}
              required
              value={raw}
              onChange={(event) => { setRaw(event.target.value); setTouched(true); }}
            />
          </div>
          {Number.isInteger(requested) && requested >= MIN_SEATS && requested <= MAX_SEATS ? (
            <div className="rounded-md border border-border bg-background p-3">
              <SeatQuoteBreakdown seats={requested} />
            </div>
          ) : null}
          {preview()}
          <p className="text-xs text-muted-foreground">{mode === "change" ? t("seatChangeHelp") : t("seatStartHelp")}</p>
          {result()}
          <SubmitButton label={mode === "change" ? t("seatChangeSubmit") : t("seatStartSubmit")} />
        </form>
      )}
      {props.openInvoice ? result() : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { changePlanAction } from "@/app/admin/actions";
import { formatMoney } from "@/lib/money";
import { SEAT_PLAN_SLUG } from "@/lib/billing/seat-pricing";
import { Loader2 } from "lucide-react";

export type ChangePlanOption = {
  id: string;
  slug: string;
  name: string;
  nameAr: string | null;
  priceMonthly: number;
  currency: string;
};

function SubmitButton() {
  const { pending } = useFormStatus();
  const t = useTranslations("adminTenants");
  return (
    <Button type="submit" size="sm" disabled={pending}>
      {pending ? <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> {t("seatsSaving")}</> : t("updatePlan")}
    </Button>
  );
}

/**
 * Plans come from the server with the tenant's current plan included, so the
 * select opens on the plan the tenant is on (an uncontrolled <select> only
 * applies defaultValue when its options exist at first render).
 */
export function ChangePlanForm({ tenantId, currentPlanId, currentCycle, plans }: { tenantId: string; currentPlanId: string; currentCycle: string; plans: ChangePlanOption[] }) {
  const [state, formAction] = useActionState(changePlanAction, { ok: false });
  const t = useTranslations("adminTenants");
  const locale = useLocale();

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="tenantId" value={tenantId} />
      <div>
        <Label htmlFor="planId">{t("plan")}</Label>
        <select
          id="planId"
          name="planId"
          defaultValue={currentPlanId}
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
        >
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {(locale === "ar" && p.nameAr) ? p.nameAr : p.name} — {p.slug === SEAT_PLAN_SLUG ? t("planPricedPerEmployee") : t("planPricePerMonth", { price: formatMoney(p.priceMonthly, p.currency, locale) })}
              {p.id === currentPlanId ? ` (${t("currentPlan")})` : ""}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="billingCycle">{t("billingCycle")}</Label>
        <Select name="billingCycle" defaultValue={currentCycle}>
          <SelectTrigger id="billingCycle"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="MONTHLY">{t("cycleMonthly")}</SelectItem>
            <SelectItem value="ANNUAL">{t("cycleAnnual")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {state && !state.ok && state.error ? <p className="text-xs text-destructive">{state.error}</p> : null}
      {state && state.ok ? <p className="text-xs text-brand-success">{t("planUpdated")}</p> : null}
      <SubmitButton />
    </form>
  );
}

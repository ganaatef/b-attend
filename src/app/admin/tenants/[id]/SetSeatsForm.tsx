"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setTenantSeatsAction } from "@/app/admin/actions";
import { MAX_SEATS, MIN_SEATS } from "@/lib/billing/seat-pricing";

type SetSeatsState = { ok: boolean; error?: string; warning?: string };

function SubmitButton() {
  const { pending } = useFormStatus();
  const t = useTranslations("adminTenants");
  return (
    <Button type="submit" size="sm" disabled={pending}>
      {pending ? <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> {t("seatsSaving")}</> : t("seatsSave")}
    </Button>
  );
}

export function SetSeatsForm({ tenantId, currentSeats, isSeatPlan }: { tenantId: string; currentSeats: number | null; isSeatPlan: boolean }) {
  const t = useTranslations("adminTenants");
  const [state, formAction] = useActionState<SetSeatsState, FormData>(setTenantSeatsAction, { ok: false });

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="tenantId" value={tenantId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="admin-seats">{t("seatsLabel")}</Label>
          <Input id="admin-seats" name="seats" type="number" min={MIN_SEATS} max={MAX_SEATS} required defaultValue={currentSeats ?? undefined} />
        </div>
        <div>
          <Label htmlFor="admin-seats-reason">{t("seatsReason")}</Label>
          <Input id="admin-seats-reason" name="reason" maxLength={500} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{isSeatPlan ? t("seatsHelpSeatPlan") : t("seatsHelpFixedPlan")}</p>
      {state.error ? <p className="text-xs text-destructive">{state.error}</p> : null}
      {state.ok ? <p className="text-xs text-brand-success">{t("seatsSaved")}</p> : null}
      {state.warning ? <p className="text-xs text-amber-700">{state.warning}</p> : null}
      <SubmitButton />
    </form>
  );
}

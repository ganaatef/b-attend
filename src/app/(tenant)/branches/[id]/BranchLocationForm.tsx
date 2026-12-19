"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LocationFields } from "@/components/branches/LocationFields";
import { updateBranchLocationAction } from "../../actions";
import { ServerError } from "@/components/forms/ServerError";

type Props = {
  branchId: string;
  latitude: number | null;
  longitude: number | null;
  geofenceRadius: number;
};

export function BranchLocationForm({ branchId, latitude, longitude, geofenceRadius }: Props) {
  const t = useTranslations("branches");
  const [state, formAction, pending] = useActionState(updateBranchLocationAction, { ok: false });
  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="branchId" value={branchId} />
      <LocationFields defaultLatitude={latitude} defaultLongitude={longitude} defaultRadius={geofenceRadius} />
      <div className="flex items-center gap-3 sm:col-span-3">
        {state.error && <p className="text-xs text-destructive"><ServerError message={state.error} /></p>}
        {state.ok && <p className="text-xs text-brand-success">{t("locationSaved")}</p>}
        <Button type="submit" size="sm" disabled={pending} className="ms-auto">
          {pending ? <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> {t("saving")}</> : t("saveLocation")}
        </Button>
      </div>
    </form>
  );
}

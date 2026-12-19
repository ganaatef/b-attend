"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateBranchDetailsAction, type BranchDetailsState } from "../../actions";

type Props = {
  branchId: string;
  name: string;
  code: string | null;
  address: string | null;
  city: string | null;
  area: string | null;
};

export function BranchDetailsForm({ branchId, name, code, address, city, area }: Props) {
  const t = useTranslations("branches");
  const [state, formAction, pending] = useActionState<BranchDetailsState, FormData>(updateBranchDetailsAction, { ok: false });
  const errorText = state.errorCode ? t(`detailsErrors.${state.errorCode}`) : null;
  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="branchId" value={branchId} />
      <div className="sm:col-span-2">
        <Label htmlFor="branch-name">{t("nameLabel")}</Label>
        <Input id="branch-name" name="name" required maxLength={120} defaultValue={name} />
      </div>
      <div>
        <Label htmlFor="branch-code">{t("branchCode")}</Label>
        <Input id="branch-code" name="code" dir="ltr" maxLength={32} defaultValue={code ?? ""} />
      </div>
      <div>
        <Label htmlFor="branch-address">{t("addressLabel")}</Label>
        <Input id="branch-address" name="address" maxLength={300} defaultValue={address ?? ""} />
      </div>
      <div>
        <Label htmlFor="branch-city">{t("cityLabel")}</Label>
        <Input id="branch-city" name="city" maxLength={120} defaultValue={city ?? ""} />
      </div>
      <div>
        <Label htmlFor="branch-area">{t("areaLabel")}</Label>
        <Input id="branch-area" name="area" maxLength={120} defaultValue={area ?? ""} />
      </div>
      <div className="flex items-center gap-3 sm:col-span-3">
        {errorText && <p className="text-xs text-destructive">{errorText}</p>}
        {state.ok && <p role="status" className="text-xs text-brand-success">{t("detailsSaved")}</p>}
        <Button type="submit" size="sm" disabled={pending} className="ms-auto">
          {pending ? <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> {t("saving")}</> : t("saveDetails")}
        </Button>
      </div>
    </form>
  );
}

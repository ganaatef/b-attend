"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Building2, Check, Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createCompanyFromLeadAction, type CreateCompanyField, type CreateCompanyState } from "@/app/admin/lead-actions";
import { MAX_SEATS, MIN_SEATS, monthlySeatPrice } from "@/lib/billing/seat-pricing";
import { formatMoney } from "@/lib/money";

const BUSINESS_TYPES = [
  "RESTAURANT", "CAFE", "CLOUD_KITCHEN", "CENTRAL_KITCHEN", "RETAIL_CHAIN", "GYM",
  "CLINIC", "WAREHOUSE", "SECURITY_COMPANY", "CLEANING_COMPANY", "MULTI_BRANCH_OPS", "OTHER",
] as const;

export type LeadForCompany = {
  id: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  businessType: string | null;
  employeesCount: number | null;
  branchesCount: number | null;
  city: string | null;
};

const selectClass = "flex h-9 w-full rounded-lg border border-input bg-card px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring";

function SubmitButton() {
  const { pending } = useFormStatus();
  const t = useTranslations("adminLeads");
  return (
    <Button type="submit" disabled={pending}>
      {pending ? <><Loader2 className="me-1.5 h-4 w-4 animate-spin" /> {t("creating")}</> : t("createCompanySubmit")}
    </Button>
  );
}

function CreateCompanyForm({ lead, trialDays }: { lead: LeadForCompany; trialDays: number }) {
  const [state, formAction] = useActionState<CreateCompanyState, FormData>(createCompanyFromLeadAction, { ok: false });
  const t = useTranslations("adminLeads");
  const tBusiness = useTranslations("businessTypes");
  const locale = useLocale();
  const [mode, setMode] = useState<"TRIAL" | "SEATS">("TRIAL");
  const [seats, setSeats] = useState(String(Math.max(MIN_SEATS, lead.employeesCount ?? MIN_SEATS)));
  const [copied, setCopied] = useState(false);

  if (state.ok) {
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(state.invitationUrl);
        setCopied(true);
      } catch {
        setCopied(false);
      }
    };
    return (
      <div className="space-y-4">
        <p className="text-sm font-medium text-brand-success">{t("createdTitle")}</p>
        {state.emailSent ? <p className="text-sm text-foreground">{t("inviteEmailed")}</p> : null}
        <div className="space-y-1.5">
          <Label htmlFor="invitationUrl">{t("inviteLinkLabel")}</Label>
          <div className="flex gap-2">
            <Input id="invitationUrl" readOnly dir="ltr" value={state.invitationUrl} onFocus={(event) => event.currentTarget.select()} className="font-mono text-xs" />
            <Button type="button" variant="outline" size="sm" onClick={copy} aria-label={t("copyLink")}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span className="ms-1.5">{copied ? t("copied") : t("copyLink")}</span>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("inviteLinkHelp", { date: new Date(state.expiresAt).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB") })}
          </p>
        </div>
        {state.invoiceNumber ? <p className="text-xs text-muted-foreground">{t("invoiceCreated", { number: state.invoiceNumber })}</p> : null}
        <Link href={`/admin/tenants/${state.tenantId}`} className="inline-flex text-sm font-medium text-brand-accent hover:underline">{t("openCompany")}</Link>
      </div>
    );
  }

  const fieldError = (field: CreateCompanyField) =>
    !state.ok && state.field === field ? <p className="mt-1 text-xs text-destructive">{t("fieldInvalid")}</p> : null;
  const seatsNumber = Number(seats);
  const seatsValid = Number.isInteger(seatsNumber) && seatsNumber >= MIN_SEATS && seatsNumber <= MAX_SEATS;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="leadId" value={lead.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Label htmlFor="companyName">{t("companyNameLabel")}</Label><Input id="companyName" name="companyName" required defaultValue={lead.company ?? ""} />{fieldError("companyName")}</div>
        <div><Label htmlFor="ownerName">{t("ownerName")}</Label><Input id="ownerName" name="ownerName" required defaultValue={lead.name} />{fieldError("ownerName")}</div>
        <div><Label htmlFor="ownerPhone">{t("ownerPhone")}</Label><Input id="ownerPhone" name="ownerPhone" type="tel" dir="ltr" required defaultValue={lead.phone ?? ""} />{fieldError("ownerPhone")}</div>
        <div className="sm:col-span-2"><Label htmlFor="ownerEmail">{t("ownerEmail")}</Label><Input id="ownerEmail" name="ownerEmail" type="email" dir="ltr" required defaultValue={lead.email ?? ""} />{fieldError("ownerEmail")}</div>
        <div>
          <Label htmlFor="businessType">{t("businessType")}</Label>
          <select id="businessType" name="businessType" defaultValue={lead.businessType ?? "OTHER"} className={selectClass}>
            {BUSINESS_TYPES.map((type) => <option key={type} value={type}>{tBusiness(type)}</option>)}
          </select>
        </div>
        <div><Label htmlFor="city">{t("city")}</Label><Input id="city" name="city" defaultValue={lead.city ?? ""} /></div>
        <div><Label htmlFor="employeesCount">{t("employeesLabel")}</Label><Input id="employeesCount" name="employeesCount" type="number" min={0} defaultValue={lead.employeesCount ?? 0} />{fieldError("employeesCount")}</div>
        <div><Label htmlFor="branchesCount">{t("branchesLabel")}</Label><Input id="branchesCount" name="branchesCount" type="number" min={0} defaultValue={lead.branchesCount ?? 0} />{fieldError("branchesCount")}</div>
      </div>

      <fieldset className="space-y-2 rounded-md border border-border p-3">
        <legend className="px-1 text-xs font-medium text-muted-foreground">{t("planLabel")}</legend>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" name="billingMode" value="TRIAL" checked={mode === "TRIAL"} onChange={() => setMode("TRIAL")} className="mt-1" />
          <span><span className="font-medium text-foreground">{t("planTrial", { days: trialDays })}</span><br /><span className="text-xs text-muted-foreground">{t("planTrialDesc")}</span></span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" name="billingMode" value="SEATS" checked={mode === "SEATS"} onChange={() => setMode("SEATS")} className="mt-1" />
          <span><span className="font-medium text-foreground">{t("planSeats")}</span><br /><span className="text-xs text-muted-foreground">{t("planSeatsDesc")}</span></span>
        </label>
        {mode === "SEATS" ? (
          <div className="ps-6">
            <Label htmlFor="seats">{t("seatsLabel")}</Label>
            <Input id="seats" name="seats" type="number" min={MIN_SEATS} max={MAX_SEATS} required value={seats} onChange={(event) => setSeats(event.target.value)} className="w-40" />
            {seatsValid ? <p className="mt-1 text-xs text-muted-foreground">{t("seatsPrice", { amount: formatMoney(monthlySeatPrice(seatsNumber), "EGP", locale) })}</p> : null}
            {fieldError("seats")}
          </div>
        ) : null}
      </fieldset>

      {!state.ok && state.errorCode && !state.field ? <p className="text-sm text-destructive">{t(`createErrors.${state.errorCode}`)}</p> : null}
      {!state.ok && state.errorCode && state.field ? <p className="text-sm text-destructive">{t("createErrors.INVALID_INPUT")}</p> : null}
      <p className="text-xs text-muted-foreground">{t("createCompanyNote")}</p>
      <div className="flex justify-end"><SubmitButton /></div>
    </form>
  );
}

/**
 * "Create company" for one lead. The dialog stays mounted after the lead is
 * converted (the page refreshes behind it) so the one-time invitation link
 * stays visible until the admin closes the dialog.
 */
export function CreateCompanyDialog({ lead, converted, trialDays }: { lead: LeadForCompany; converted: boolean; trialDays: number }) {
  const t = useTranslations("adminLeads");
  const [open, setOpen] = useState(false);

  return (
    <>
      {!converted ? (
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setOpen(true)}>
          <Building2 className="me-1 h-3.5 w-3.5" /> {t("createCompany")}
        </Button>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("createCompanyTitle")}</DialogTitle>
            <DialogDescription>{t("createCompanyDesc")}</DialogDescription>
          </DialogHeader>
          {open ? <CreateCompanyForm lead={lead} trialDays={trialDays} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

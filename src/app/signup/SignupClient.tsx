"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { signupRequestAction, type SignupRequestField, type SignupRequestState } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const initialState: SignupRequestState = { ok: false };

function SubmitButton() {
  const { pending } = useFormStatus();
  const t = useTranslations("signup");
  return (
    <Button type="submit" disabled={pending} className="w-full sm:w-auto">
      {pending ? <><Loader2 className="me-2 h-4 w-4 animate-spin" /> {t("submitting")}</> : t("submit")}
    </Button>
  );
}

/** Pricing links pass ?employees=N; use it to prefill the count. */
function prefilledCount(raw: string | null): string {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 && n <= 100_000 ? String(n) : "";
}

export function SignupRequestForm() {
  const [state, formAction] = useActionState<SignupRequestState, FormData>(signupRequestAction, initialState);
  const t = useTranslations("signup");
  const searchParams = useSearchParams();

  if (state.ok) {
    return (
      <div className="rounded-lg border border-brand-accent/30 bg-brand-accent/5 p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-brand-success" />
        <h2 className="mt-3 text-base font-semibold text-foreground">{t("successTitle")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("successDesc")}</p>
        <div className="mt-5 flex justify-center">
          <Link href="/" className="inline-flex items-center justify-center rounded-md border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-muted">{t("backToHome")}</Link>
        </div>
      </div>
    );
  }

  const fieldErrors = state.fieldErrors ?? {};
  const errorFor = (field: SignupRequestField) => {
    const code = fieldErrors[field];
    return code ? <p className="mt-1 text-xs text-destructive">{t(`errors.${code}`)}</p> : null;
  };

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <div className="rounded-lg border border-border bg-card/50 p-4">
        <h3 className="text-sm font-semibold text-foreground">{t("companyDetails")}</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Label htmlFor="companyName">{t("companyName")}</Label><Input id="companyName" name="companyName" required maxLength={120} autoComplete="organization" />{errorFor("companyName")}</div>
          <div><Label htmlFor="employeesCount">{t("employeesCount")}</Label><Input id="employeesCount" name="employeesCount" type="number" inputMode="numeric" min={0} defaultValue={prefilledCount(searchParams.get("employees"))} />{errorFor("employeesCount")}</div>
          <div><Label htmlFor="branchesCount">{t("branchesCount")}</Label><Input id="branchesCount" name="branchesCount" type="number" inputMode="numeric" min={0} />{errorFor("branchesCount")}</div>
          <div className="sm:col-span-2"><Label htmlFor="city">{t("city")}</Label><Input id="city" name="city" maxLength={80} autoComplete="address-level2" />{errorFor("city")}</div>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card/50 p-4">
        <h3 className="text-sm font-semibold text-foreground">{t("contactDetails")}</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="contactName">{t("contactName")}</Label><Input id="contactName" name="contactName" required maxLength={120} autoComplete="name" />{errorFor("contactName")}</div>
          <div><Label htmlFor="phone">{t("phone")}</Label><Input id="phone" name="phone" type="tel" dir="ltr" required maxLength={32} autoComplete="tel" placeholder="+20 100 123 4567" />{errorFor("phone")}</div>
          <div className="sm:col-span-2"><Label htmlFor="email">{t("email")}</Label><Input id="email" name="email" type="email" dir="ltr" required maxLength={254} autoComplete="email" placeholder="name@company.com" />{errorFor("email")}</div>
        </div>
        <div className="mt-3"><Label htmlFor="message">{t("messageOptional")}</Label><Textarea id="message" name="message" rows={3} maxLength={2000} placeholder={t("messagePlaceholder")} />{errorFor("message")}</div>
      </div>

      {state.formError ? <p className="text-sm text-destructive">{t("errors.generic")}</p> : null}
      <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">{t("privacyNote")} <Link href="/legal/privacy" className="font-medium text-brand-accent hover:underline">{t("privacy")}</Link></p>
        <SubmitButton />
      </div>
      <p className="text-xs text-muted-foreground">{t("haveAccount")} <Link href="/login" className="font-medium text-brand-accent hover:underline">{t("signIn")}</Link></p>
    </form>
  );
}

export function SignupClient() {
  const t = useTranslations("signup");
  return (
    <>
      <section className="border-b border-border bg-gradient-to-b from-card to-background"><div className="mx-auto max-w-3xl px-4 py-12 text-center sm:px-6 lg:px-8"><h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{t("title")}</h1><p className="mt-3 text-sm text-muted-foreground sm:text-base">{t("subtitle")}</p></div></section>
      <section className="bg-background"><div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8"><SignupRequestForm /></div></section>
    </>
  );
}

export default SignupClient;

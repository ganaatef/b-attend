"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  forgotPasswordAction,
  type ForgotPasswordState,
} from "@/app/(auth)/actions";
import { AlertCircle, CheckCircle, Mail } from "lucide-react";

export function ForgotPasswordClient() {
  const t = useTranslations("auth");
  const [state, formAction, pending] = useActionState<
    ForgotPasswordState,
    FormData
  >(forgotPasswordAction, { ok: true, message: "" });
  const tErr = useTranslations("auth.errors");
  const tNotice = useTranslations("auth.notices");
  const errorText = state && !state.ok ? (state.errorCode ? tErr(state.errorCode) : state.error) : undefined;
  const noticeText = state && state.ok ? (state.noticeCode ? tNotice(state.noticeCode) : state.message) : undefined;

  return (
    <form action={formAction} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="email">{t("email")}</Label>
        <Input
          id="email"
          name="email"
          type="email"
          placeholder="you@company.com"
          required
          autoComplete="email"
        />
      </div>

      {errorText && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{errorText}</AlertDescription>
        </Alert>
      )}

      {noticeText && (
        <Alert>
          <CheckCircle className="h-4 w-4" />
          <AlertDescription>{noticeText}</AlertDescription>
        </Alert>
      )}

      <Button
        type="submit"
        disabled={pending}
        className="w-full bg-brand-navy hover:bg-brand-navy/90"
        size="lg"
      >
        <Mail className="mr-2 h-4 w-4" />
        {pending ? t("sending") : t("sendResetLink")}
      </Button>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  resetPasswordAction,
  type ResetPasswordState,
} from "@/app/(auth)/actions";
import { AlertCircle, CheckCircle, Lock } from "lucide-react";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";

export function ResetPasswordClient({
  token,
  userId,
}: {
  token: string;
  userId: string;
}) {
  const t = useTranslations("auth");
  const [state, formAction, pending] = useActionState<
    ResetPasswordState,
    FormData
  >(resetPasswordAction, { ok: true, message: "" });
  const tErr = useTranslations("auth.errors");
  const tNotice = useTranslations("auth.notices");
  const errorText = state && !state.ok ? (state.errorCode ? tErr(state.errorCode) : state.error) : undefined;
  const noticeText = state && state.ok ? (state.noticeCode ? tNotice(state.noticeCode) : state.message) : undefined;

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="userId" value={userId} />

      <div className="space-y-2">
        <Label htmlFor="newPassword">{t("newPassword")}</Label>
        <Input
          id="newPassword"
          name="newPassword"
          type="password"
          placeholder="••••••••••"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          required
          autoComplete="new-password"
        />
        <p className="text-xs text-muted-foreground">{t("passwordRule")}</p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirmPassword">{t("confirmPassword")}</Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          placeholder="••••••••"
          required
          autoComplete="new-password"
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
          <AlertDescription>
            {noticeText}{" "}
            <Link href="/login" className="font-medium text-primary hover:underline">
              {t("login")}
            </Link>
          </AlertDescription>
        </Alert>
      )}

      <Button
        type="submit"
        disabled={pending}
        className="w-full bg-brand-navy hover:bg-brand-navy/90"
        size="lg"
      >
        <Lock className="me-2 h-4 w-4" />
        {pending ? t("resetting") : t("resetPassword")}
      </Button>
    </form>
  );
}

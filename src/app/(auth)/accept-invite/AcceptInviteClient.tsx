"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";
import { acceptInviteAction, type AcceptInviteState } from "@/app/(auth)/invite-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, CheckCircle2, KeyRound } from "lucide-react";

export function AcceptInviteClient({ token, isArabic }: { token: string; isArabic: boolean }) {
  const [state, formAction, pending] = useActionState<AcceptInviteState, FormData>(acceptInviteAction, { ok: false });
  const t = useTranslations("auth");
  const tErr = useTranslations("auth.errors");
  const tNotice = useTranslations("auth.notices");
  const errorText = !state.ok ? (state.errorCode ? tErr(state.errorCode) : state.error) : undefined;

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="token" value={token} />

      <div className="space-y-2">
        <Label htmlFor="password">{isArabic ? "كلمة المرور الجديدة" : "New password"}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          required
          autoComplete="new-password"
          placeholder="••••••••••"
        />
        <p className="text-xs text-muted-foreground">{t("passwordRule")}</p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirmPassword">{isArabic ? "تأكيد كلمة المرور" : "Confirm password"}</Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          required
          autoComplete="new-password"
          placeholder="••••••••••"
        />
      </div>

      {errorText ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{errorText}</AlertDescription>
        </Alert>
      ) : null}

      {state.ok ? (
        <Alert>
          <CheckCircle2 className="h-4 w-4" />
          <AlertDescription className="space-y-2">
            <p>{state.noticeCode ? tNotice(state.noticeCode) : state.message}</p>
            <Link href={state.next ? `/login?next=${encodeURIComponent(state.next)}` : "/login"} className="inline-block font-semibold text-primary hover:underline">
              {isArabic ? "تسجيل الدخول" : "Sign in"}
            </Link>
          </AlertDescription>
        </Alert>
      ) : (
        <Button type="submit" disabled={pending} className="w-full" size="lg">
          <KeyRound className="me-2 h-4 w-4" />
          {pending
            ? (isArabic ? "جاري تفعيل الحساب..." : "Activating account...")
            : (isArabic ? "تفعيل حسابي" : "Activate my account")}
        </Button>
      )}
    </form>
  );
}

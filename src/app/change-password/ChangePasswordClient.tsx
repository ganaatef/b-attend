"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  changePasswordAction,
  type ChangePasswordState,
} from "@/app/(auth)/actions";
import { KeyRound } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";
import { useEffect } from "react";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";

export function ChangePasswordClient() {
  const t = useTranslations("auth");
  const tErr = useTranslations("auth.errors");
  const router = useRouter();

  const [state, formAction, pending] = useActionState<ChangePasswordState, FormData>(
    changePasswordAction,
    { ok: false },
  );
  const errorText = state && !state.ok ? (state.errorCode ? tErr(state.errorCode) : state.error) : undefined;
  const fieldError = (field: "currentPassword" | "newPassword" | "confirmPassword") => {
    const code = state && !state.ok ? state.fieldErrors?.[field] : undefined;
    return code ? tErr(code) : undefined;
  };

  useEffect(() => {
    if (state && state.ok) {
      toast.success(t("passwordChangedSuccess"));
      router.push("/login?reason=loggedout");
    } else if (errorText) {
      toast.error(errorText);
    }
  }, [state, router, t, errorText]);

  return (
    <form action={formAction} className="space-y-5">

      <div>
        <label htmlFor="currentPassword" className="block text-sm font-medium text-foreground mb-1.5">
          {t("currentPassword")}
        </label>
        <input
          id="currentPassword"
          name="currentPassword"
          type="password"
          required
          autoComplete="current-password"
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        />
        {fieldError("currentPassword") ? (
          <p className="mt-1 text-sm text-destructive">{fieldError("currentPassword")}</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="newPassword" className="block text-sm font-medium text-foreground mb-1.5">
          {t("newPassword")}
        </label>
        <input
          id="newPassword"
          name="newPassword"
          type="password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          required
          autoComplete="new-password"
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        />
        <p className="mt-1 text-xs text-muted-foreground">{t("passwordRule")}</p>
        {fieldError("newPassword") ? (
          <p className="mt-1 text-sm text-destructive">{fieldError("newPassword")}</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="confirmPassword" className="block text-sm font-medium text-foreground mb-1.5">
          {t("confirmNewPassword")}
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          required
          autoComplete="new-password"
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        />
        {fieldError("confirmPassword") ? (
          <p className="mt-1 text-sm text-destructive">{fieldError("confirmPassword")}</p>
        ) : null}
      </div>

      {errorText ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{errorText}</AlertDescription>
        </Alert>
      ) : null}

      <Button
        type="submit"
        disabled={pending}
        className="w-full bg-brand-navy hover:bg-brand-navy/90"
        size="lg"
      >
        <KeyRound className="mr-2 h-4 w-4" />
        {pending ? t("updating") : t("updatePassword")}
      </Button>
    </form>
  );
}

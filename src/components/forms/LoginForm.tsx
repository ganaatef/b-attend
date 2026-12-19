"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { startTransition, useActionState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Form, TextField } from "@/components/forms/fields";
import { loginSchema, type LoginInput } from "@/lib/validations";
import { launchLoginAction, type LaunchLoginState } from "@/app/(auth)/launch-actions";
import { LogIn, AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import Link from "next/link";

export function LoginForm() {
  const sp = useSearchParams();
  const router = useRouter();
  const reason = sp.get("reason");
  const next = sp.get("next");
  const t = useTranslations("auth");
  const tErr = useTranslations("auth.errors");

  const [state, formAction, pending] = useActionState<LaunchLoginState, FormData>(
    launchLoginAction,
    { ok: false },
  );

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema) as any,
    defaultValues: {
      email: "",
      password: "",
    },
  });

  useEffect(() => {
    if (state && state.ok && state.forcePasswordChange) {
      router.push("/change-password");
    }
  }, [state, router]);

  // Server errors arrive as codes so they can be shown in the user's language.
  const errorText = state && !state.ok
    ? (state.errorCode ? tErr(state.errorCode) : state.error)
    : undefined;

  useEffect(() => {
    if (errorText) {
      toast.error(errorText);
      // Keep the email the user typed; only the password has to be retyped.
      form.setValue("password", "");
    }
  }, [state, errorText, form]);

  // Submitting through onSubmit (not the form's action prop) stops React from
  // resetting the form after a failed sign-in, which used to wipe the email.
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  const reasonBanner =
    reason === "unauthenticated"
      ? t("pleaseSignIn")
      : reason === "loggedout"
        ? t("signedOut")
        : reason === "forbidden"
          ? t("noPermission")
          : null;

  return (
    <Form {...form}>
      <form action={formAction} onSubmit={handleSubmit} className="space-y-5">
        {reasonBanner ? (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{reasonBanner}</AlertDescription>
          </Alert>
        ) : null}
        {next ? (
          <input type="hidden" name="next" value={next} />
        ) : null}

        <TextField
          control={form.control}
          name="email"
          label={t("email")}
          type="email"
          placeholder="you@company.com"
          required
          autoComplete="email"
        />
        <TextField
          control={form.control}
          name="password"
          label={t("password")}
          type="password"
          placeholder="••••••••"
          required
          autoComplete="current-password"
        />

        <div className="flex justify-end">
          <Link
            href="/forgot-password"
            className="text-sm text-primary hover:underline"
          >
            {t("forgotPassword")}
          </Link>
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
          <LogIn className="me-2 h-4 w-4 rtl:rotate-180" />
          {pending ? t("signingIn") : t("signInButton")}
        </Button>
      </form>
    </Form>
  );
}

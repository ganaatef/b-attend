/** /login — sign-in page */
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LoginForm } from "@/components/forms/LoginForm";
import { openDemoAction } from "@/app/(auth)/launch-actions";
import { demoVisitor } from "@/lib/auth/demo-company";
import { selfSignupOpen } from "@/lib/onboarding/self-signup";
import { Button } from "@/components/ui/button";
import { AuthShell, authFooterLinkClass } from "@/components/auth/AuthShell";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("signIn") };
}

export default async function LoginPage() {
  const t = await getTranslations("auth");
  const [demo, selfSignup] = await Promise.all([demoVisitor().catch(() => null), selfSignupOpen().catch(() => false)]);
  return (
    <AuthShell
      subtitle={t("signInTitle")}
      footer={
        <>
          {t("noAccount")}{" "}
          <Link href="/signup" className={authFooterLinkClass}>
            {selfSignup ? t("startTrial") : t("requestAccess")}
          </Link>
        </>
      }
    >
      <LoginForm />
      {demo ? (
        <form action={openDemoAction} className="mt-4 border-t border-border pt-4">
          <Button type="submit" variant="outline" className="w-full">{t("openDemo")}</Button>
          <p className="mt-1.5 text-center text-xs text-muted-foreground">{t("openDemoHint")}</p>
        </form>
      ) : null}
    </AuthShell>
  );
}

/** /login — sign-in page */
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LoginForm } from "@/components/forms/LoginForm";
import { AuthShell, authFooterLinkClass } from "@/components/auth/AuthShell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("signIn") };
}

export default async function LoginPage() {
  const t = await getTranslations("auth");
  return (
    <AuthShell
      subtitle={t("signInTitle")}
      footer={
        <>
          {t("noAccount")}{" "}
          <Link href="/signup" className={authFooterLinkClass}>
            {t("requestAccess")}
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}

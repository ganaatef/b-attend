import { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordClient } from "./ForgotPasswordClient";
import { AuthShell, authFooterLinkClass } from "@/components/auth/AuthShell";

export const metadata: Metadata = {
  title: "Forgot Password",
};

export default async function ForgotPasswordPage() {
  const t = await getTranslations("auth");

  return (
    <AuthShell
      title={t("forgotPasswordTitle")}
      subtitle={t("forgotPasswordSubtitle")}
      footer={
        <>
          {t("rememberPassword")}{" "}
          <Link href="/login" className={authFooterLinkClass}>
            {t("backToLogin")}
          </Link>
        </>
      }
    >
      <ForgotPasswordClient />
    </AuthShell>
  );
}

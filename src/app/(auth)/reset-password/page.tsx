import { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ResetPasswordClient } from "./ResetPasswordClient";
import { AuthShell, authFooterLinkClass } from "@/components/auth/AuthShell";

export const metadata: Metadata = {
  title: "Reset Password",
};

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; userId?: string }>;
}) {
  return (
    <ResetPasswordPageInner searchParams={searchParams} />
  );
}

async function ResetPasswordPageInner({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; userId?: string }>;
}) {
  const t = await getTranslations("auth");
  const { token, userId } = await searchParams;

  if (!token || !userId) {
    return (
      <AuthShell>
        <div className="space-y-4 text-center">
          <h2 className="text-xl font-bold text-foreground">
            {t("invalidResetLink")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("invalidResetLinkDesc")}
          </p>
          <Link
            href="/forgot-password"
            className="inline-block font-semibold text-[#0b5cab] hover:underline"
          >
            {t("requestNewResetLink")}
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t("resetPassword")}
      subtitle={t("enterNewPassword")}
      footer={
        <Link href="/login" className={authFooterLinkClass}>
          {t("backToLogin")}
        </Link>
      }
    >
      <ResetPasswordClient token={token} userId={userId} />
    </AuthShell>
  );
}

/** /change-password — forced password change page */
import { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ChangePasswordClient } from "./ChangePasswordClient";
import { AuthShell } from "@/components/auth/AuthShell";

export const metadata: Metadata = {
  title: "Change Password",
};

export default async function ChangePasswordPage() {
  const t = await getTranslations("auth");

  return (
    <AuthShell title={t("changePasswordTitle")} subtitle={t("changePasswordSubtitle")}>
      <ChangePasswordClient />
    </AuthShell>
  );
}

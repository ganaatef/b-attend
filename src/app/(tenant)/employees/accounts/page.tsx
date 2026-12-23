/** /employees/accounts — staff app accounts for everyone at once. */
import { getTranslations } from "next-intl/server";
import { Smartphone } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { isMobilePasswordPilotEnabled } from "@/lib/auth/mobile-password-pilot";
import { PageHeader } from "@/components/app/PageHeader";
import { Card } from "@/components/ui/card";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { accountStatus } from "@/lib/employees/accounts";
import { StaffAccounts } from "./StaffAccounts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function StaffAccountsPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant" || session.role !== "COMPANY_OWNER") return <NoAccess />;
  const t = await getTranslations("staffAccounts");
  const status = await accountStatus(session.tenantId);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={t("title")} description={t("description")} icon={Smartphone} back={{ href: "/employees", label: t("back") }} />
      {isMobilePasswordPilotEnabled()
        ? <StaffAccounts {...status} />
        : <Card className="border-border p-5 text-sm">{t("off")}</Card>}
    </div>
  );
}

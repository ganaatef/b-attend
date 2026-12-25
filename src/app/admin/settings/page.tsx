/** /admin/settings */
import { db } from "@/lib/db";
import { requirePlatformPage } from "@/lib/auth/platform-page-guard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { emailConfigured } from "@/lib/email/transactional";
import { EmailTest } from "./EmailTest";
import { SettingsForm } from "./SettingsForm";
import { getTranslations } from "next-intl/server";
import { adminPageMetadata } from "@/lib/admin-metadata";
import { PageHeader } from "@/components/app/PageHeader";
import { Settings as PageIcon } from "lucide-react";

export async function generateMetadata() {
  return adminPageMetadata("adminSettings");
}

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  await requirePlatformPage("settings");
  const t = await getTranslations("adminSettings");
  const [settings, plans, companies] = await Promise.all([
    db.systemSetting.findFirst({ where: { isMain: true }, include: { defaultPlan: true } }),
    db.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    db.tenant.findMany({ where: { deletedAt: null, status: { in: ["ACTIVE", "TRIAL_ACTIVE"] } }, select: { id: true, name: true }, orderBy: { name: "asc" }, take: 500 }),
  ]);
  if (!settings) return <div className="p-4 text-sm text-muted-foreground">System settings not initialized. Run `bun prisma/seed.ts`.</div>;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        icon={PageIcon}
      />
      <Card>
        <CardHeader><CardTitle className="text-sm font-semibold text-foreground">{t("general")}</CardTitle></CardHeader>
        <CardContent><SettingsForm settings={settings} plans={plans} companies={companies} emailReady={emailConfigured()} /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-sm font-semibold text-foreground">{t("email")}</CardTitle></CardHeader>
        <CardContent><EmailTest ready={emailConfigured()} /></CardContent>
      </Card>
    </div>
  );
}

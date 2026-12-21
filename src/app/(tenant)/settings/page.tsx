/** /settings */
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CustomerSettingsForm } from "./CustomerSettingsForm";
import { runMarkAbsentAction } from "./actions";
import { AlertTriangle, CalendarHeart, Scale } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/PageHeader";
import { Settings as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session?.tenantId) return <NoAccess />;
  const t = await getTranslations("settings");
  const tRules = await getTranslations("attendanceRules");
  if (session.role !== "COMPANY_OWNER" && session.role !== "HR_ADMIN") {
    return <div className="p-4 text-sm text-muted-foreground">{t("ownerOnly")}</div>;
  }
  const settings = await db.companySettings.findUnique({ where: { companyId: session.tenantId } });

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("companyDesc")}
        icon={PageIcon}
      />
      <Link href="/settings/work-rules" className="flex items-center gap-3 rounded-xl border border-border bg-card/70 p-3 text-sm transition-colors hover:bg-muted/40">
        <CalendarHeart className="h-5 w-5 shrink-0 text-brand-accent" />
        <span className="flex-1">
          <span className="block font-medium text-foreground">{t("workRulesLink")}</span>
          <span className="block text-xs text-muted-foreground">{t("workRulesLinkDesc")}</span>
        </span>
      </Link>
      <Link href="/settings/attendance-rules" className="flex items-center gap-3 rounded-xl border border-border bg-card/70 p-3 text-sm transition-colors hover:bg-muted/40">
        <Scale className="h-5 w-5 shrink-0 text-brand-accent" />
        <span className="flex-1">
          <span className="block font-medium text-foreground">{tRules("linkTitle")}</span>
          <span className="block text-xs text-muted-foreground">{tRules("linkHint")}</span>
        </span>
      </Link>
      <Card>
        <CardHeader><CardTitle className="text-sm font-semibold text-foreground">{t("general")}</CardTitle></CardHeader>
        <CardContent><CustomerSettingsForm settings={settings} /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-sm font-semibold text-foreground">{t("maintenance")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-start gap-3 rounded-md border border-amber-300 bg-amber-50/40 p-3 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div className="flex-1">
              <p className="font-medium text-amber-900">{t("markAbsentTitle")}</p>
              <p className="text-xs text-amber-800">{t("markAbsentDesc")}</p>
            </div>
          </div>
          <form action={async (fd) => { "use server"; await runMarkAbsentAction(Number(fd.get("daysBack") ?? 1)); }} className="flex items-center gap-2">
            <input type="number" name="daysBack" min={1} max={90} defaultValue={1} className="h-9 w-24 rounded-lg border border-input bg-card px-3 text-sm" />
            <Button type="submit" size="sm" variant="outline">{t("runMarkAbsent")}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

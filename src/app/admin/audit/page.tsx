/** /admin/audit */
import { db } from "@/lib/db";
import { requirePlatformPage } from "@/lib/auth/platform-page-guard";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { ScrollText } from "lucide-react";
import { DEFAULT_TIME_ZONE, formatDateTime } from "@/lib/utils";
import { getTranslations, getLocale } from "next-intl/server";
import { displayAuditAction } from "@/lib/locale-display";
import { adminPageMetadata } from "@/lib/admin-metadata";
import { PageHeader } from "@/components/app/PageHeader";
import { ScrollText as PageIcon } from "lucide-react";

export async function generateMetadata() {
  return adminPageMetadata("adminAudit");
}

export const dynamic = "force-dynamic";

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<{ action?: string }> }) {
  await requirePlatformPage("audit");
  const t = await getTranslations("adminAudit");
  const locale = await getLocale();
  const params = await searchParams;
  const where: any = params.action ? { action: params.action } : {};
  const logs = await db.platformAuditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 200 });
  const actions = await db.platformAuditLog.findMany({ distinct: ["action"], select: { action: true } });

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        icon={PageIcon}
      />
      <div className="flex flex-wrap gap-1.5">
        <a href="/admin/audit" className="ba-pill" data-active={!params.action}>{t("all")}</a>
        {actions.map((a) => (
          <a key={a.action} href={`/admin/audit?action=${a.action}`} className="ba-pill" data-active={params.action === a.action}>{displayAuditAction(a.action, locale)}</a>
        ))}
      </div>
      <Card className="border-border">
        {logs.length === 0 ? <EmptyState title={t("noAudit")} icon={ScrollText} /> : (
          <div className="ba-table-wrap">
            <table className="ba-table">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-start font-medium">{t("when")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("actor")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("action")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("entity")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("reason")}</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(l.createdAt, "en-US", DEFAULT_TIME_ZONE)}</td>
                    <td className="px-4 py-2.5 text-xs text-foreground">{l.actorEmail}</td>
                    <td className="px-4 py-2.5"><Badge variant="outline" className="text-xs">{displayAuditAction(l.action, locale)}</Badge></td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{l.entityType ?? "—"} {l.entityId ? `· ${l.entityId.slice(0, 8)}` : ""}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{l.reason ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

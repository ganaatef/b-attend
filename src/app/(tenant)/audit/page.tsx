/** /audit — tenant-scoped audit log */
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { ScrollText } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { displayAuditAction } from "@/lib/locale-display";
import { getLocaleCode } from "@/lib/locale";
import { getTenantTimeZone } from "@/lib/auth/tenant";
import { PageHeader } from "@/components/app/PageHeader";
import { ScrollText as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  // Audit events are not consistently tagged with an employee/branch scope.
  // Only a company-wide audit.view grant may see the full company audit log.
  const scope = await getPermissionAccessScopes({ companyId: session.tenantId, userId: session.sub, legacyRole: session.role, permission: "audit.view" });
  if (!scope.tenant) return <NoAccess />;
  const t = await getTranslations("audit");
  const locale = await getLocaleCode();
  const params = await searchParams;
  const where: any = { companyId: session.tenantId };
  if (params.action) where.action = params.action;
  const [logs, actions, timeZone] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 200 }),
    db.auditLog.findMany({ where: { companyId: session.tenantId }, distinct: ["action"], select: { action: true } }),
    getTenantTimeZone(session.tenantId),
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        icon={PageIcon}
      />
      <div className="flex flex-wrap gap-1.5">
        <a href="/audit" className="ba-pill" data-active={!params.action}>{t("all")}</a>
        {actions.map((a) => <a key={a.action} href={`/audit?action=${a.action}`} className="ba-pill" data-active={params.action === a.action}>{displayAuditAction(a.action, locale)}</a>)}
      </div>
      <Card className="border-border">
        {logs.length === 0 ? <EmptyState title={t("noAudit")} icon={ScrollText} /> : (
          <div className="ba-table-wrap">
            <table className="ba-table">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-start font-medium">{t("time")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("actor")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("action")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("entity")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("details")}</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(l.createdAt, "en-US", timeZone)}</td>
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

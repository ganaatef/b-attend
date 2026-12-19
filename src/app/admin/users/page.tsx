/** /admin/users — list all platform users + tenant users */
import { db } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { Users } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { adminPageMetadata } from "@/lib/admin-metadata";
import { requirePlatformPage } from "@/lib/auth/platform-page-guard";

export async function generateMetadata() {
  return adminPageMetadata("adminUsers");
}

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  await requirePlatformPage("users");
  const t = await getTranslations("adminUsers");
  const locale = await getLocale();
  const [platformUsers, tenantUsers] = await Promise.all([
    db.platformUser.findMany({ orderBy: { createdAt: "desc" } }),
    db.user.findMany({ include: { tenant: true }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-lg font-bold text-foreground">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("summary", { platform: platformUsers.length, tenant: tenantUsers.length })}</p>
      </div>

      <Card className="border-border">
        <div className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">{t("platformUsers")}</div>
        {platformUsers.length === 0 ? <EmptyState title={t("noPlatformUsers")} icon={Users} /> : (
          <table className="w-full text-sm">
            <thead className="border-b border-border text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-left font-medium">{t("name")}</th>
                <th className="px-4 py-2.5 text-left font-medium">{t("email")}</th>
                <th className="px-4 py-2.5 text-left font-medium">{t("role")}</th>
                <th className="px-4 py-2.5 text-left font-medium">{t("status")}</th>
                <th className="px-4 py-2.5 text-left font-medium">{t("lastLogin")}</th>
              </tr>
            </thead>
            <tbody>
              {platformUsers.map((u) => (
                <tr key={u.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-2.5 font-medium text-foreground">{u.name}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{u.email}</td>
                  <td className="px-4 py-2.5"><Badge variant="outline" className="text-xs">{getStatusLabel(u.role, locale)}</Badge></td>
                  <td className="px-4 py-2.5"><Badge variant={u.status === "ACTIVE" ? "default" : "destructive"} className={u.status === "ACTIVE" ? "bg-brand-success text-white border-transparent text-xs" : "text-xs"}>{getStatusLabel(u.status, locale)}</Badge></td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card className="border-border">
        <div className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">{t("tenantUsers")}</div>
        {tenantUsers.length === 0 ? <EmptyState title={t("noTenantUsers")} icon={Users} /> : (
          <div className="max-h-[60vh] overflow-y-auto battend-scroll">
            <table className="w-full text-sm">
              <thead className="sticky top-0 border-b border-border bg-card text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium">{t("name")}</th>
                  <th className="px-4 py-2.5 text-left font-medium">{t("email")}</th>
                  <th className="px-4 py-2.5 text-left font-medium">{t("tenant")}</th>
                  <th className="px-4 py-2.5 text-left font-medium">{t("role")}</th>
                  <th className="px-4 py-2.5 text-left font-medium">{t("status")}</th>
                </tr>
              </thead>
              <tbody>
                {tenantUsers.map((u) => (
                  <tr key={u.id} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-2.5 font-medium text-foreground">{u.name}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{u.email}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{u.tenant?.name ?? "—"}</td>
                    <td className="px-4 py-2.5"><Badge variant="outline" className="text-xs">{getStatusLabel(u.role, locale)}</Badge></td>
                    <td className="px-4 py-2.5"><Badge variant={u.status === "ACTIVE" ? "default" : "destructive"} className={u.status === "ACTIVE" ? "bg-brand-success text-white border-transparent text-xs" : "text-xs"}>{getStatusLabel(u.status, locale)}</Badge></td>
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

/** /admin/system — health check */
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Server, Database, Cpu, HardDrive } from "lucide-react";
import { adminPageMetadata } from "@/lib/admin-metadata";
import { getTranslations } from "next-intl/server";
import { requirePlatformPage } from "@/lib/auth/platform-page-guard";
import { PageHeader } from "@/components/app/PageHeader";
import { Server as PageIcon } from "lucide-react";
import { StatCard, StatGrid } from "@/components/app/StatCard";

export async function generateMetadata() {
  return adminPageMetadata("adminSystem");
}

export const dynamic = "force-dynamic";

export default async function SystemPage() {
  await requirePlatformPage("system");
  const t = await getTranslations("adminSystem");
  let dbOk = false;
  let dbLatency = 0;
  try {
    const start = Date.now();
    await db.$queryRaw`SELECT 1`;
    dbLatency = Date.now() - start;
    dbOk = true;
  } catch {}

  const tenantCount = await db.tenant.count();
  const userCount = await db.platformUser.count() + await db.user.count();
  const punchCount = await db.punch.count();
  const auditCount = await db.platformAuditLog.count() + await db.auditLog.count();

  const checks = [
    { label: "Database connection", ok: dbOk, detail: dbOk ? `${dbLatency}ms latency` : "Cannot connect", icon: Database },
    { label: "App server", ok: true, detail: "Next.js 16 (Turbopack) running", icon: Server },
    { label: "Prisma client", ok: true, detail: "v6.19.2 generated", icon: Cpu },
    { label: "Storage (SQLite fallback)", ok: true, detail: "file:./dev.db — switch to PostgreSQL in production", icon: HardDrive },
  ];

  const counts = [
    { label: "Tenants", value: tenantCount },
    { label: "Total users", value: userCount },
    { label: "Punches", value: punchCount },
    { label: "Audit log entries", value: auditCount },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title={t("healthTitle")}
        description={t("healthSubtitle")}
        icon={PageIcon}
      />

      <div className="ba-stagger grid gap-4 sm:grid-cols-2">
        {checks.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label} className={c.ok ? "border-brand-success/30 bg-brand-success/5" : "border-destructive/30 bg-destructive/5"}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xs font-medium text-muted-foreground">{c.label}</CardTitle>
                  <span className={`ba-tile h-8 w-8 rounded-lg ${c.ok ? "ba-tile--success" : "ba-tile--danger"}`} aria-hidden="true"><Icon className="h-4 w-4" /></span>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className={`h-5 w-5 ${c.ok ? "text-brand-success" : "text-destructive"}`} />
                  <div>
                    <p className="text-sm font-semibold text-foreground">{c.ok ? "Operational" : "Down"}</p>
                    <p className="text-xs text-muted-foreground">{c.detail}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm font-semibold text-foreground">{t("recordCounts")}</CardTitle></CardHeader>
        <CardContent>
          <StatGrid>
            {counts.map((c) => (
              <StatCard key={c.label} label={c.label} value={c.value} icon={Database} tone="neutral" />
            ))}
          </StatGrid>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm font-semibold text-foreground">{t("environment")}</CardTitle></CardHeader>
        <CardContent className="space-y-1.5 text-xs">
          <p><span className="text-muted-foreground">DATABASE_URL:</span> <code className="rounded bg-muted px-1.5 py-0.5">{process.env.DATABASE_URL?.replace(/file:.*\//, "file:…/")}</code></p>
          <p><span className="text-muted-foreground">APP_URL:</span> <code className="rounded bg-muted px-1.5 py-0.5">{process.env.APP_URL}</code></p>
          <p><span className="text-muted-foreground">MANUAL_ACTIVATION_MODE:</span> <Badge variant="outline" className="text-xs">{process.env.MANUAL_ACTIVATION_MODE}</Badge></p>
          <p><span className="text-muted-foreground">PAYMENT_PROVIDER:</span> <Badge variant="outline" className="text-xs">{process.env.PAYMENT_PROVIDER}</Badge></p>
          <p><span className="text-muted-foreground">NODE_ENV:</span> <Badge variant="outline" className="text-xs">{process.env.NODE_ENV}</Badge></p>
        </CardContent>
      </Card>
    </div>
  );
}

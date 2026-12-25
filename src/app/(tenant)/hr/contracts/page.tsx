/** /hr/contracts — Employee Contracts list with CRUD + Excel export */
import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { hasHrPermission } from "@/lib/hr/permissions";
import { FileText, Download, Lock, Plus, AlertTriangle, Eye } from "lucide-react";
import { getStatusLabel } from "@/lib/status-labels";
import { displayContractType } from "@/lib/locale-display";
import { getLocaleCode } from "@/lib/locale";
import { PageHeader } from "@/components/app/PageHeader";
import { FileText as PageIcon } from "lucide-react";
import { StatCard, StatGrid } from "@/components/app/StatCard";
import { Activity as ActivityIcon, CalendarX as CalendarXIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function HrContractsPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "EMPLOYEE" || session.role === "BRANCH_MANAGER") return <NoAccess />;
  const tid = session.tenantId;
  const t = await getTranslations("hrContracts");
  const locale = await getLocaleCode();

  const featureCheck = await canUseHrFeature(tid, "hr_core");
  if (!featureCheck.allowed) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <Card className="border-dashed border-amber-300 bg-amber-50/40">
          <div className="pt-6 pb-6 text-center">
            <Lock className="mx-auto h-8 w-8 text-amber-500" />
            <h3 className="mt-2 text-sm font-semibold text-foreground">{t("featureGateTitle")}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{t("upgradeMessage")}</p>
          </div>
        </Card>
      </div>
    );
  }

  const canManage = await hasHrPermission("MANAGE_CONTRACTS");
  const canExport = await hasHrPermission("EXPORT_HR_EXCEL");

  const thirtyDays = new Date();
  thirtyDays.setDate(thirtyDays.getDate() + 30);

  const [contracts, stats] = await Promise.all([
    db.employeeContract.findMany({
      where: { companyId: tid },
      include: { employee: { select: { id: true, fullName: true, employeeCode: true, branch: { select: { name: true } } } } },
      orderBy: { startDate: "desc" },
    }),
    db.employeeContract.aggregate({
      where: { companyId: tid },
      _count: true,
    }),
  ]);

  const activeCount = contracts.filter((c) => c.status === "ACTIVE").length;
  const expiringCount = contracts.filter((c) => c.status === "ACTIVE" && c.endDate && new Date(c.endDate) <= thirtyDays).length;
  const expiredCount = contracts.filter((c) => c.status === "EXPIRED").length;

  const statusColor = (status: string) => {
    switch (status) {
      case "ACTIVE": return "border-emerald-600/20 bg-emerald-50 text-emerald-800";
      case "EXPIRED": return "bg-destructive/10 text-destructive border-destructive/20";
      case "TERMINATED": return "bg-destructive/10 text-destructive border-destructive/20";
      case "DRAFT": return "bg-muted text-muted-foreground border-border";
      case "RENEWED": return "bg-blue-50 text-blue-600 border-blue-200";
      default: return "";
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title={t("contractsTitle")}
        description={<>{contracts.length} {t("totalLabel")} · {activeCount} {t("activeLabel")} · {expiringCount} {t("expiringWithin30")}</>}
        icon={PageIcon}
        actions={
          <>
            <div className="flex flex-wrap items-center gap-2">
              {canExport && (
                <Link href="/api/tenant/hr/contracts/excel" className="ba-action ba-action--ghost">
                  <Download className="h-3.5 w-3.5" /> {t("exportExcel")}
                </Link>
              )}
              {canManage && (
                <Link href="/hr/contracts/new" className="ba-action">
                  <Plus className="h-3.5 w-3.5" /> {t("newContractBtn")}
                </Link>
              )}
            </div>
          </>
        }
      />

      <StatGrid columns={3}>
        <StatCard label={t("activeContracts")} value={activeCount} icon={ActivityIcon} />
        <StatCard label={t("expiringIn30")} value={expiringCount} icon={CalendarXIcon} highlight={expiringCount > 0} />
        <StatCard label={t("expiredLabel")} value={expiredCount} icon={CalendarXIcon} />
      </StatGrid>

      <Card className="border-border">
        {contracts.length === 0 ? (
          <EmptyState title={t("noContracts")} description={t("createFirst")} icon={FileText} />
        ) : (
          <div className="divide-y divide-border/60">
            {contracts.map((c) => {
              const isExpiring = c.status === "ACTIVE" && c.endDate && new Date(c.endDate) <= thirtyDays;
              return (
                <Link key={c.id} href={`/hr/contracts/${c.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-muted/20 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${isExpiring ? "bg-amber-100" : "bg-muted"}`}>
                      <FileText className={`h-4 w-4 ${isExpiring ? "text-amber-700" : "text-muted-foreground"}`} />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">{c.contractNumber}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.employee.fullName} ({c.employee.employeeCode}) · {displayContractType(c.contractType, locale)}
                        {c.employee.branch ? ` · ${c.employee.branch.name}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-end text-xs text-muted-foreground">
                      <p><bdi dir="ltr">{new Date(c.startDate).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-US")}</bdi> — {c.endDate ? <bdi dir="ltr">{new Date(c.endDate).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-US")}</bdi> : t("openLabel")}</p>
                      {isExpiring && <p className="flex items-center gap-1 text-amber-700 font-medium"><AlertTriangle className="h-3 w-3" /> {t("expiringSoonBadge")}</p>}
                    </div>
                    <Badge variant={c.status === "ACTIVE" ? "default" : "outline"} className={`text-xs ${statusColor(c.status)}`}>{getStatusLabel(c.status, locale)}</Badge>
                    <Eye className="h-4 w-4 text-muted-foreground" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

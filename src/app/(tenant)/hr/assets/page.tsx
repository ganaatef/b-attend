import { getStatusLabel } from "@/lib/status-labels";
import { dateLocale } from "@/lib/locale-display";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { hasHrPermission, getManagedBranchIds } from "@/lib/hr/permissions";
import { Package, Lock, Plus, Eye, ArrowRightLeft } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { PageHeader } from "@/components/app/PageHeader";
import { Package as PageIcon } from "lucide-react";
import { StatCard, StatGrid } from "@/components/app/StatCard";
import { AlertOctagon as AlertOctagonIcon, Archive as ArchiveIcon, Layers as LayersIcon, PackageCheck as PackageCheckIcon, SearchX as SearchXIcon, UserCheck as UserCheckIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function HrAssetsPage({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string }> }) {
  const locale = await getLocale();
  const statusLocale = await getLocale();
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "EMPLOYEE") return <NoAccess />;
  const tid = session.tenantId;
  const { tab, status } = await searchParams;
  const t = await getTranslations("hrAssets");

  const featureCheck = await canUseHrFeature(tid, "hr_assets");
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

  const canManage = await hasHrPermission("MANAGE_ASSETS");
  const isBranchManager = session.role === "BRANCH_MANAGER";
  const managedBranchIds = isBranchManager ? await getManagedBranchIds(session.sub, tid) : [];

  const branchFilter = isBranchManager && managedBranchIds.length > 0
    ? { assignments: { some: { employee: { branchId: { in: managedBranchIds } } } } }
    : {};

  const [assets, assignments] = await Promise.all([
    db.asset.findMany({
      where: { companyId: tid, ...branchFilter },
      orderBy: { createdAt: "desc" },
    }),
    db.assetAssignment.findMany({
      where: { companyId: tid, ...(isBranchManager && managedBranchIds.length > 0 ? { employee: { branchId: { in: managedBranchIds } } } : {}) },
      include: {
        asset: { select: { id: true, name: true, code: true, type: true } },
        employee: { select: { id: true, fullName: true, employeeCode: true } },
      },
      orderBy: { assignedAt: "desc" },
    }),
  ]);

  const totalCount = assets.length;
  const availableCount = assets.filter((a) => a.status === "AVAILABLE").length;
  const assignedCount = assets.filter((a) => a.status === "ASSIGNED").length;
  const lostCount = assets.filter((a) => a.status === "LOST").length;
  const damagedCount = assets.filter((a) => a.status === "DAMAGED").length;
  const retiredCount = assets.filter((a) => a.status === "RETIRED").length;

  const statusColor = (s: string) => {
    switch (s) {
      case "AVAILABLE": return "border-emerald-600/20 bg-emerald-50 text-emerald-800";
      case "ASSIGNED": return "bg-blue-50 text-blue-600 border-blue-200";
      case "LOST": return "bg-destructive/10 text-destructive border-destructive/20";
      case "DAMAGED": return "bg-amber-50 text-amber-700 border-amber-200";
      case "RETIRED": return "bg-muted text-muted-foreground border-border";
      default: return "";
    }
  };

  const filteredAssignments = status
    ? assignments.filter((a) => a.status === status)
    : assignments;

  const activeAssignments = assignments.filter((a) => a.status === "ASSIGNED").length;
  const returnedAssignments = assignments.filter((a) => a.status === "RETURNED").length;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title={t("assetsAndUniforms")}
        description={t("totalSummary", { total: totalCount, available: availableCount, assigned: activeAssignments })}
        icon={PageIcon}
        actions={
          <>
            <div className="flex flex-wrap items-center gap-2">
              {canManage && (
                <>
                  <Link href="/hr/assets/assignments/new" className="ba-action ba-action--ghost">
                    <ArrowRightLeft className="h-3.5 w-3.5" /> {t("newAssignment")}
                  </Link>
                  <Link href="/hr/assets/new" className="ba-action">
                    <Plus className="h-3.5 w-3.5" /> {t("addAsset")}
                  </Link>
                </>
              )}
            </div>
          </>
        }
      />

      <StatGrid columns={6}>
        <StatCard label={t("totalAssets")} value={totalCount} icon={LayersIcon} />
        <StatCard label={t("available")} value={availableCount} icon={PackageCheckIcon} />
        <StatCard label={t("assigned")} value={assignedCount} icon={UserCheckIcon} />
        <StatCard label={t("lost")} value={lostCount} icon={SearchXIcon} />
        <StatCard label={t("damaged")} value={damagedCount} icon={AlertOctagonIcon} />
        <StatCard label={t("retired")} value={retiredCount} icon={ArchiveIcon} />
      </StatGrid>

      <Tabs defaultValue={tab || "catalog"} className="space-y-4">
        <TabsList>
          <TabsTrigger value="catalog">{t("catalogTab")}</TabsTrigger>
          <TabsTrigger value="assignments">{t("assignmentsTab")}</TabsTrigger>
        </TabsList>

        <TabsContent value="catalog">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-foreground">{t("assetCatalog")}</CardTitle>
                {canManage && (
                  <Link href="/hr/assets/new" className="ba-action">
                    <Plus className="h-3.5 w-3.5" /> {t("addAsset")}
                  </Link>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {assets.length === 0 ? (
                <EmptyState title={t("noAssets")} description={t("noAssetsDesc")} icon={Package} />
              ) : (
                <div className="divide-y divide-border/60">
                  {assets.map((a) => (
                    <Link key={a.id} href={`/hr/assets/${a.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-muted/20 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                          <Package className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{a.name}</p>
                          <p className="text-xs text-muted-foreground">{a.code ?? "—"} · {a.type}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant={a.status === "AVAILABLE" ? "default" : "outline"} className={`text-xs ${statusColor(a.status)}`}>{t(a.status.toLowerCase() as any)}</Badge>
                        <Eye className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="assignments">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-foreground">{t("assignmentsTitle")} ({filteredAssignments.length})</CardTitle>
                {canManage && (
                  <Link href="/hr/assets/assignments/new" className="ba-action">
                    <Plus className="h-3.5 w-3.5" /> {t("newAssignment")}
                  </Link>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {filteredAssignments.length === 0 ? (
                <EmptyState title={t("noAssignments")} description={t("noAssignmentsDesc")} icon={ArrowRightLeft} />
              ) : (
                <div className="divide-y divide-border/60">
                  {filteredAssignments.map((aa) => (
                    <div key={aa.id} className="flex items-center justify-between px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                          <ArrowRightLeft className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{aa.asset.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {aa.employee.fullName} ({aa.employee.employeeCode}) · {new Date(aa.assignedAt).toLocaleDateString(dateLocale(locale))}
                            {aa.returnedAt && ` · ${t("returned")} ${new Date(aa.returnedAt).toLocaleDateString(dateLocale(locale))}`}
                          </p>
                        </div>
                      </div>
                      <Badge variant={aa.status === "ASSIGNED" ? "default" : "outline"} className={`text-xs ${statusColor(aa.status)}`}>{getStatusLabel(aa.status, statusLocale)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

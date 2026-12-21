import { getStatusLabel } from "@/lib/status-labels";
import { dateLocale } from "@/lib/locale-display";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getRolePermissions, type HrPermission } from "@/lib/hr/permissions";
import { returnAssetAction, markAssetLostAction, markAssetDamagedAction, retireAssetAction } from "../../actions";
import { Package, ArrowLeft, ArrowRightLeft } from "lucide-react";
import { AssignAssetForm } from "./AssignAssetForm";
import { getTranslations, getLocale } from "next-intl/server";
import { PageHeader } from "@/components/app/PageHeader";
import { Package as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function AssetDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const locale = await getLocale();
  const statusLocale = await getLocale();
  const t = await getTranslations("hrAssets");
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "EMPLOYEE") return <NoAccess />;
  const { id } = await params;
  const tid = session.tenantId;

  const asset = await db.asset.findFirst({
    where: { id, companyId: tid },
    include: {
      assignments: {
        include: {
          employee: { select: { id: true, fullName: true, employeeCode: true } },
        },
        orderBy: { assignedAt: "desc" },
      },
    },
  });
  if (!asset) notFound();

  const canManage = hasPerm(session.role, "MANAGE_ASSETS");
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

  const latestAssignment = asset.assignments.find((a) => a.status === "ASSIGNED") ?? null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <Link href="/hr/assets" className="text-xs text-muted-foreground hover:text-foreground">{t("backToAssets")}</Link>
        <div className="mt-1 flex items-center justify-between">
          <PageHeader
            title={asset.name}
            description={<>{asset.code ?? t("noCode")} · {getStatusLabel(asset.type, statusLocale)}</>}
            icon={PageIcon}
          />
          <Badge variant={asset.status === "AVAILABLE" ? "default" : "outline"} className={`text-xs ${statusColor(asset.status)}`}>{getStatusLabel(asset.status, statusLocale)}</Badge>
        </div>
      </div>

      <div className="ba-stagger grid gap-4 sm:grid-cols-3">
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("statusLabel")}</p>
          <p className="text-sm font-semibold text-foreground">{getStatusLabel(asset.status, statusLocale)}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("typeLabel")}</p>
          <p className="text-sm font-semibold text-foreground">{getStatusLabel(asset.type, statusLocale)}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("purchaseDate")}</p>
          <p className="text-sm font-semibold text-foreground">{asset.purchaseDate ? new Date(asset.purchaseDate).toLocaleDateString(dateLocale(locale)) : "—"}</p>
        </Card>
      </div>

      {asset.notes && (
        <Card className="border-border">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t("notesCard")}</CardTitle></CardHeader>
          <CardContent><p className="text-sm text-muted-foreground whitespace-pre-wrap">{asset.notes}</p></CardContent>
        </Card>
      )}

      {canManage && asset.status === "AVAILABLE" && (
        <Card className="border-border">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("assignAsset")}</CardTitle></CardHeader>
          <CardContent>
            <AssignAssetForm assetId={asset.id} />
          </CardContent>
        </Card>
      )}

      {canManage && latestAssignment && (
        <Card className="border-border">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("currentAssignment")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-foreground">{latestAssignment.employee.fullName} ({latestAssignment.employee.employeeCode})</p>
                <p className="text-xs text-muted-foreground">
                  {t("assignedPrefix")} {new Date(latestAssignment.assignedAt).toLocaleDateString(dateLocale(locale))}
                  {latestAssignment.conditionOnAssign && ` · ${t("conditionLabel")} ${latestAssignment.conditionOnAssign}`}
                </p>
              </div>
              <Badge variant="default" className="text-xs bg-blue-50 text-blue-600 border-blue-200">{t("assignedBadge")}</Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              <form action={async () => { "use server"; await returnAssetAction(latestAssignment.id); }}>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-brand-success px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-success/90">
                  {t("returnBtn")}
                </button>
              </form>
              <form action={async () => { "use server"; await markAssetLostAction(latestAssignment.id); }}>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/5">
                  {t("markLost")}
                </button>
              </form>
              <form action={async () => { "use server"; await markAssetDamagedAction(latestAssignment.id); }}>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 px-3 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-50">
                  {t("markDamaged")}
                </button>
              </form>
            </div>
          </CardContent>
        </Card>
      )}

      {canManage && asset.status === "AVAILABLE" && !latestAssignment && (
        <Card className="border-border">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("actions")}</CardTitle></CardHeader>
          <CardContent>
            <form action={async () => { "use server"; await retireAssetAction(asset.id); }}>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted/40">
                {t("retireAsset")}
              </button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card className="border-border">
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("assignmentHistory", { count: asset.assignments.length })}</CardTitle></CardHeader>
        <CardContent>
          {asset.assignments.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">{t("noAssignmentHistory")}</p>
          ) : (
            <div className="divide-y divide-border/60">
              {asset.assignments.map((aa) => (
                <div key={aa.id} className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                      <ArrowRightLeft className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">{aa.employee.fullName} ({aa.employee.employeeCode})</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(aa.assignedAt).toLocaleDateString(dateLocale(locale))}
                        {aa.returnedAt && ` — ${new Date(aa.returnedAt).toLocaleDateString(dateLocale(locale))}`}
                        {aa.conditionOnAssign && ` · ${t("outLabel")} ${aa.conditionOnAssign}`}
                        {aa.conditionOnReturn && ` · ${t("inLabel")} ${aa.conditionOnReturn}`}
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
    </div>
  );
}

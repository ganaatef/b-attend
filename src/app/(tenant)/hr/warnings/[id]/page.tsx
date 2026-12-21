import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { displayWarningType, dateLocale } from "@/lib/locale-display";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { getRolePermissions, type HrPermission } from "@/lib/hr/permissions";
import { resolveWarningAction, cancelWarningAction } from "../../actions";
import { AlertTriangle, Lock } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { AlertTriangle as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function WarningDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const { id } = await params;
  const tid = session.tenantId;
  if (session.role === "EMPLOYEE") return <NoAccess />;

  const t = await getTranslations("hrWarnings");
  const locale = await getLocale();

  const featureCheck = await canUseHrFeature(tid, "hr_core");
  if (!featureCheck.allowed) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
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

  const warning = await db.employeeWarning.findFirst({
    where: { id, companyId: tid },
    include: {
      employee: { select: { id: true, fullName: true, employeeCode: true, branch: { select: { name: true } }, department: { select: { name: true } } } },
    },
  });
  if (!warning) notFound();

  const issuedBy = warning.issuedById
    ? await db.user.findUnique({ where: { id: warning.issuedById }, select: { id: true, name: true, email: true } })
    : null;

  const canManage = hasPerm(session.role, "MANAGE_WARNINGS");
  const isActive = warning.status === "OPEN" || warning.status === "ACKNOWLEDGED";

  const severityBadge = (sev: string) => {
    switch (sev) {
      case "CRITICAL":
      case "HIGH":
        return <Badge variant="destructive" className="text-xs">{getStatusLabel(sev, locale)}</Badge>;
      case "MEDIUM":
        return <Badge variant="outline" className="text-xs border-amber-300 text-amber-700">{getStatusLabel(sev, locale)}</Badge>;
      case "LOW":
        return <Badge variant="default" className="text-xs">{getStatusLabel(sev, locale)}</Badge>;
      default:
        return <Badge variant="outline" className="text-xs">{getStatusLabel(sev, locale)}</Badge>;
    }
  };

  const statusBadge = (st: string) => {
    switch (st) {
      case "OPEN":
        return <Badge variant="outline" className="text-xs">{getStatusLabel(st, locale)}</Badge>;
      case "ACKNOWLEDGED":
        return <Badge variant="outline" className="text-xs bg-blue-50 text-blue-600 border-blue-200">{getStatusLabel(st, locale)}</Badge>;
      case "RESOLVED":
        return <Badge variant="default" className="text-xs bg-emerald-50 text-emerald-600 border-emerald-200">{getStatusLabel(st, locale)}</Badge>;
      case "CANCELLED":
        return <Badge variant="outline" className="text-xs bg-muted text-muted-foreground">{getStatusLabel(st, locale)}</Badge>;
      default:
        return <Badge variant="outline" className="text-xs">{getStatusLabel(st, locale)}</Badge>;
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <Link href="/hr/warnings" className="text-xs text-muted-foreground hover:text-foreground">{t("backToList")}</Link>
        <div className="mt-1 flex items-center justify-between">
          <PageHeader
            title={t("detailTitle", { type: displayWarningType(warning.type, locale) })}
            description={<>{warning.employee.fullName} ({warning.employee.employeeCode})</>}
            icon={PageIcon}
          />
          <div className="flex items-center gap-2">
            {severityBadge(warning.severity)}
            {statusBadge(warning.status)}
          </div>
        </div>
      </div>

      <div className="ba-stagger grid gap-4 sm:grid-cols-2">
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">Employee</p>
          <p className="text-sm font-semibold text-foreground">{warning.employee.fullName}</p>
          <p className="text-xs text-muted-foreground">{warning.employee.employeeCode}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("branchLabel")}</p>
          <p className="text-sm font-semibold text-foreground">{warning.employee.branch?.name ?? "—"}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("departmentLabel")}</p>
          <p className="text-sm font-semibold text-foreground">{warning.employee.department?.name ?? "—"}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">Date</p>
          <p className="text-sm font-semibold text-foreground">{new Date(warning.date).toLocaleDateString(dateLocale(locale))}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("issuedBy")}</p>
          <p className="text-sm font-semibold text-foreground">{issuedBy?.name ?? "—"}</p>
          {issuedBy?.email && <p className="text-xs text-muted-foreground">{issuedBy.email}</p>}
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("createdLabel")}</p>
          <p className="text-sm font-semibold text-foreground">{new Date(warning.createdAt).toLocaleDateString(dateLocale(locale))}</p>
        </Card>
      </div>

      <Card className="border-border">
        <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t("reasonCard")}</CardTitle></CardHeader>
        <CardContent><p className="text-sm text-muted-foreground whitespace-pre-wrap">{warning.reason}</p></CardContent>
      </Card>

      {warning.actionTaken && (
        <Card className="border-border">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t("actionTakenCard")}</CardTitle></CardHeader>
          <CardContent><p className="text-sm text-muted-foreground whitespace-pre-wrap">{warning.actionTaken}</p></CardContent>
        </Card>
      )}

      {warning.notes && (
        <Card className="border-border">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t("notesCard")}</CardTitle></CardHeader>
          <CardContent><p className="text-sm text-muted-foreground whitespace-pre-wrap">{warning.notes}</p></CardContent>
        </Card>
      )}

      {warning.acknowledgedByEmployee && (
        <Card className="border-border">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t("acknowledgmentCard")}</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-foreground">{t("acknowledgedByEmployee")}</p>
            {warning.acknowledgedAt && (
              <p className="text-xs text-muted-foreground">{t("onDate", { date: new Date(warning.acknowledgedAt).toLocaleDateString(dateLocale(locale)) })}</p>
            )}
          </CardContent>
        </Card>
      )}

      {canManage && isActive && (
        <Card className="border-border">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("actionsCard")}</CardTitle></CardHeader>
          <CardContent className="flex gap-2">
            <form action={async () => { "use server"; await resolveWarningAction(warning.id); }}>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700">
                {t("resolve")}
              </button>
            </form>
            <form action={async () => { "use server"; await cancelWarningAction(warning.id); }}>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/5">
                {t("cancelWarning")}
              </button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

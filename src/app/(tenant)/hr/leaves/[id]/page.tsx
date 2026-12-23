/** /hr/leaves/[id] — Leave request detail + approve/reject actions */
import { getStatusLabel } from "@/lib/status-labels";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApproveLeaveButton } from "@/components/hr/ApproveLeaveButton";
import { workedDayLabels } from "@/lib/hr/worked-leave-days";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { getRolePermissions, type HrPermission } from "@/lib/hr/permissions";
import { rejectLeaveRequestAction, cancelLeaveRequestAction } from "../../actions";
import { CalendarDays, Lock } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { DocumentLink } from "@/components/forms/DocumentLink";
import { leaveTypeDisplayName } from "@/lib/hr/leave-rules";
import { formatDayKey } from "@/lib/time/tenant-time";
import { PageHeader } from "@/components/app/PageHeader";
import { CalendarDays as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function LeaveRequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const statusLocale = await getLocale();
  const t = await getTranslations("hrLeaves");
  const td = await getTranslations("documents");
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "EMPLOYEE") return <NoAccess />;
  const { id } = await params;
  const tid = session.tenantId;

  const featureCheck = await canUseHrFeature(tid, "hr_leave");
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

  const lr = await db.leaveRequest.findFirst({
    where: { id, companyId: tid },
    include: {
      employee: { select: { id: true, fullName: true, employeeCode: true, branch: { select: { name: true } }, department: { select: { name: true } } } },
      leaveType: true,
    },
  });
  if (!lr) notFound();
  const worked = await workedDayLabels(tid, lr.status === "PENDING" ? [lr] : [], statusLocale);

  const canApprove = hasPerm(session.role, "APPROVE_LEAVE");
  const statusColor = (status: string) => {
    switch (status) {
      case "APPROVED": return "border-emerald-600/20 bg-emerald-50 text-emerald-800";
      case "REJECTED": return "bg-destructive/10 text-destructive border-destructive/20";
      case "PENDING": return "bg-amber-50 text-amber-700 border-amber-200";
      case "CANCELLED": return "bg-muted text-muted-foreground border-border";
      default: return "";
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <Link href="/hr/leaves" className="text-xs text-muted-foreground hover:text-foreground">{t("backToLeave")}</Link>
        <div className="mt-1 flex items-center justify-between">
          <PageHeader
            title={t("leaveRequest")}
            description={<>{lr.employee.fullName} ({lr.employee.employeeCode})</>}
            icon={PageIcon}
          />
          <Badge variant={lr.status === "APPROVED" ? "default" : "outline"} className={`text-xs ${statusColor(lr.status)}`}>{getStatusLabel(lr.status, statusLocale)}</Badge>
        </div>
      </div>

      <div className="ba-stagger grid gap-4 sm:grid-cols-2">
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("leaveType")}</p>
          <p className="text-sm font-semibold text-foreground">{leaveTypeDisplayName(lr.leaveType, statusLocale.startsWith("ar"))} ({lr.leaveType.code})</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("paid")}</p>
          <p className="text-sm font-semibold text-foreground">{lr.leaveType.paid ? t("yes") : t("no")}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("startDate")}</p>
          <p className="text-sm font-semibold text-foreground">{formatDayKey(lr.startDate, statusLocale)}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("endDate")}</p>
          <p className="text-sm font-semibold text-foreground">{formatDayKey(lr.endDate, statusLocale)}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("daysCount")}</p>
          <p className="text-sm font-semibold text-foreground">{lr.daysCount}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("branch")}</p>
          <p className="text-sm font-semibold text-foreground">{lr.employee.branch?.name ?? "—"}</p>
        </Card>
      </div>

      {lr.reason && (
        <Card className="border-border">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t("reason")}</CardTitle></CardHeader>
          <CardContent><p className="text-sm text-muted-foreground whitespace-pre-wrap">{lr.reason}</p></CardContent>
        </Card>
      )}

      <Card className="border-border p-4">
        <p className="text-xs text-muted-foreground">{td("view")}</p>
        {lr.attachmentId ? (
          <div className="mt-1"><DocumentLink id={lr.attachmentId} label={td("attached")} /></div>
        ) : (
          <p className={`mt-1 text-sm ${lr.leaveType.requiresDocument ? "font-medium text-amber-700" : "text-muted-foreground"}`}>{td("missing")}</p>
        )}
      </Card>

      {lr.managerNotes && (
        <Card className="border-border">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t("managerNotes")}</CardTitle></CardHeader>
          <CardContent><p className="text-sm text-muted-foreground whitespace-pre-wrap">{lr.managerNotes}</p></CardContent>
        </Card>
      )}

      {canApprove && lr.status === "PENDING" && (
        <Card className="border-border">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("actions")}</CardTitle></CardHeader>
          <CardContent className="flex gap-2">
            <ApproveLeaveButton id={lr.id} worked={worked.get(lr.id) ?? null} className="rounded-md bg-brand-success px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-success/90" />
            <form action={async () => { "use server"; await rejectLeaveRequestAction(lr.id); }}>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/5">
                {t("reject")}
              </button>
            </form>
          </CardContent>
        </Card>
      )}

      {(lr.status === "PENDING" || lr.status === "APPROVED") && (
        <Card className="border-border">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("cancelRequest")}</CardTitle></CardHeader>
          <CardContent>
            <form action={async () => { "use server"; await cancelLeaveRequestAction(lr.id); }}>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted/40">
                {t("cancelRequest")}
              </button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

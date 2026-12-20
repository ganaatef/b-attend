/** /approvals/[id] — detail + approve/reject form */
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DecideForm } from "./DecideForm";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { formatDateTime } from "@/lib/utils";
import { getTenantTimeZone } from "@/lib/auth/tenant";
import { formatDayKey, formatTenantTime, normalizeDayKey, shiftPunchWindow, tenantDayBounds, tenantToday, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { displayApprovalType, displayPunchType } from "@/lib/locale-display";
import { PageHeader } from "@/components/app/PageHeader";
import { CheckSquare as PageIcon } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ApprovalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTranslations("approvals");
  const locale = await getLocale();
  const session = await getSession();
  if (!session?.tenantId) return null;
  const timeZone = await getTenantTimeZone(session.tenantId);
  const { id } = await params;
  const req = await db.approvalRequest.findFirst({
    where: { id, companyId: session.tenantId },
    include: { employee: { include: { branch: true } }, branch: true },
  });
  if (!req) notFound();

  const canDecide = session.role === "COMPANY_OWNER" || session.role === "HR_ADMIN" || session.role === "BRANCH_MANAGER";
  // The request's attendance day: the shift's punch window when that day has a
  // timed schedule (so a night shift's next-morning clock-out shows), else the
  // tenant's local day.
  const dayKey = req.date ? normalizeDayKey(req.date) : tenantToday(timeZone).key;
  const daySchedule = await db.schedule.findUnique({
    where: { companyId_employeeId_date: { companyId: session.tenantId, employeeId: req.employeeId, date: dayKey } },
    select: { expectedStart: true, expectedEnd: true },
  });
  const dayBounds = tenantDayBounds(ymdFromDayKey(dayKey), timeZone);
  const punchWindow = daySchedule?.expectedStart && daySchedule.expectedEnd
    ? shiftPunchWindow(daySchedule.expectedStart, daySchedule.expectedEnd)
    : { from: dayBounds.start, to: dayBounds.end };
  const punches = req.employee ? await db.punch.findMany({
    where: { companyId: session.tenantId, employeeId: req.employeeId, timestamp: { gte: punchWindow.from, lte: punchWindow.to } },
    orderBy: { timestamp: "asc" },
  }) : [];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={displayApprovalType(req.type, locale)}
        description={<>{req.employee?.fullName} · {req.employee?.employeeCode}</>}
        icon={PageIcon}
        back={{ href: "/approvals", label: t("backToApprovals") }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={req.status === "PENDING" ? "secondary" : req.status === "APPROVED" ? "default" : req.status === "REJECTED" ? "destructive" : "outline"} className={req.status === "PENDING" ? "bg-amber-100 text-amber-800 border-transparent text-xs" : req.status === "APPROVED" ? "bg-brand-success text-white border-transparent text-xs" : "text-xs"}>{getStatusLabel(req.status, locale)}</Badge>
          {req.date && <span className="text-xs text-muted-foreground">{t("forLabel")} {formatDayKey(req.date, "en-US", { year: "numeric", month: "numeric", day: "numeric" })}</span>}
        </div>
      </PageHeader>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("requestDetails")}</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div><span className="text-muted-foreground">{t("employeeLabel")}</span> <span className="font-medium text-foreground">{req.employee?.fullName}</span></div>
          <div><span className="text-muted-foreground">{t("branchLabel")}</span> <span className="font-medium text-foreground">{req.branch?.name ?? "—"}</span></div>
          <div><span className="text-muted-foreground">{t("reasonLabel")}</span> <span className="text-foreground">{req.reason}</span></div>
          {req.requestedData && <div><span className="text-muted-foreground">{t("requestedLabel")}</span> <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{req.requestedData}</code></div>}
          <div><span className="text-muted-foreground">{t("requestedByLabel")}</span> <span className="text-foreground">{req.requestedById ?? "—"}</span></div>
          <div><span className="text-muted-foreground">{t("createdLabel")}</span> <span className="text-foreground">{formatDateTime(req.createdAt, "en-US", timeZone)}</span></div>
          {req.managerNotes && <div><span className="text-muted-foreground">{t("managerNotesLabel")}</span> <span className="text-foreground">{req.managerNotes}</span></div>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("punchesOnDate")}</CardTitle></CardHeader>
        <CardContent>
          {punches.length === 0 ? <EmptyState title={t("noPunches")} /> : (
            <div className="space-y-1.5">
              {punches.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-md border border-border/60 bg-card px-3 py-2 text-xs">
                   <span className="font-medium text-foreground">{displayPunchType(p.type, locale)}</span>
                  <span className="text-muted-foreground">{formatTenantTime(p.timestamp, timeZone)} · {p.source} · {p.insideGeofence ? t("inLabel") : t("outLabel")}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {canDecide && req.status === "PENDING" && (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("decisionCard")}</CardTitle></CardHeader>
          <CardContent><DecideForm requestId={req.id} /></CardContent>
        </Card>
      )}
    </div>
  );
}

/** /requests — employee's own requests + new request form */
import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { RequestForm } from "./RequestForm";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { displayApprovalType } from "@/lib/locale-display";
import { formatDayKey, tenantYmd } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { PageHeader } from "@/components/app/PageHeader";
import { Inbox as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function RequestsPage() {
  const t = await getTranslations("requests");
  const locale = await getLocale();
  const session = await getSession();
  if (!session?.tenantId) return <NoAccess />;

  // Find employee for this user
  const user = await db.user.findUnique({ where: { id: session.sub }, include: { employee: true } });
  const employee = user?.employee;

  const todayYmd = tenantYmd(new Date(), await getCompanyTimeZone(session.tenantId));

  const requests = employee ? await db.approvalRequest.findMany({
    where: { employeeId: employee.id },
    include: { branch: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  }) : [];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        icon={PageIcon}
      />

      <Link href="/my-leave" className="flex items-center justify-between rounded-xl border border-border bg-card/70 px-3 py-2.5 text-sm transition-colors hover:bg-muted/40"><span><span className="block font-medium text-foreground">{t("leaveRequest")}</span><span className="block text-xs text-muted-foreground">{t("typedLeaveLink")}</span></span><span aria-hidden className="text-muted-foreground rtl:rotate-180">→</span></Link>

      <Link href="/missions" className="flex items-center justify-between rounded-xl border border-border bg-card/70 px-3 py-2.5 text-sm transition-colors hover:bg-muted/40">
        <span><span className="block font-medium text-foreground">{t("missionLink")}</span><span className="block text-xs text-muted-foreground">{t("missionLinkDesc")}</span></span>
        <span aria-hidden className="text-muted-foreground rtl:rotate-180">→</span>
      </Link>

      {employee ? (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("newRequest")}</CardTitle></CardHeader>
          <CardContent><RequestForm employeeId={employee.id} branchId={employee.branchId ?? undefined} today={todayYmd} /></CardContent>
        </Card>
      ) : (
        <Card><CardContent className="py-6"><p className="text-center text-sm text-muted-foreground">{t("noLinkedEmployee")}</p></CardContent></Card>
      )}

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("recentRequests")}</CardTitle></CardHeader>
        <CardContent>
          {requests.length === 0 ? <EmptyState title={t("noRequests")} /> : (
            <div className="space-y-2">
              {requests.map((r) => (
                <div key={r.id} className="ba-row px-3 py-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-foreground">{displayApprovalType(r.type, locale)}</span>
                    <Badge variant={r.status === "PENDING" ? "secondary" : r.status === "APPROVED" ? "default" : r.status === "REJECTED" ? "destructive" : "outline"} className={r.status === "PENDING" ? "border-amber-600/25 bg-amber-50 text-amber-900" : r.status === "APPROVED" ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : "text-xs"}>{getStatusLabel(r.status, locale)}</Badge>
                  </div>
                  {r.reason ? <p className="mt-1 text-xs text-muted-foreground">{r.reason}</p> : null}
                  {r.type === "OVERTIME" && r.proposedMinutes != null ? (
                    <p className="mt-1 text-xs font-semibold text-foreground">
                      {r.status === "APPROVED"
                        ? t("otApprovedMinutes", { minutes: r.approvedMinutes ?? 0 })
                        : t("otProposedMinutes", { minutes: r.proposedMinutes })}
                      {r.status === "PENDING" && r.approvalStep >= 2 ? <span className="ms-2 font-normal text-muted-foreground">· {t("otWaitingHr")}</span> : null}
                    </p>
                  ) : null}
                  {r.date && <p className="text-xs text-muted-foreground">{t("for")} <bdi dir="ltr">{formatDayKey(r.date, locale === "ar" ? "ar-EG" : "en-GB", { year: "numeric", month: "long", day: "numeric" })}</bdi></p>}
                  {r.managerNotes && <p className="mt-1 text-xs text-foreground">{r.status === "REJECTED" ? t("rejectReason") : t("manager")} {r.managerNotes}</p>}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

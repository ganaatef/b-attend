/** /my-leave — Employee self-service leave */
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { MyLeaveClient } from "./MyLeaveClient";
import { CalendarDays } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { ensureDefaultLeaveTypes, ensureLeaveBalances } from "@/lib/hr/leave-balances";
import { leaveTypeDisplayName } from "@/lib/hr/leave-rules";
import { formatDayKey, tenantToday } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { PageHeader } from "@/components/app/PageHeader";
import { CalendarDays as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function MyLeavePage() {
  const t = await getTranslations("myLeave");
  const locale = await getLocale();
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;

  const tid = session.tenantId;

  const user = await db.user.findUnique({ where: { id: session.sub }, include: { employee: true } });
  const employee = user?.employee;

  if (!employee) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader
          title={t("title")}
          description={t("subtitle")}
          icon={PageIcon}
        />
        <Card>
          <CardContent className="py-6">
            <p className="text-center text-sm text-muted-foreground">{t("noLinkedEmployee")}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const employeeId = employee.id;
  const isArabic = locale.startsWith("ar");
  const currentYear = Number(tenantToday(await getCompanyTimeZone(tid)).ymd.slice(0, 4));
  await ensureDefaultLeaveTypes(tid);
  await ensureLeaveBalances(tid, employeeId, currentYear);

  const [leaveTypeRows, leaveBalances, leaveRequestRows] = await Promise.all([
    db.leaveType.findMany({ where: { companyId: tid, active: true }, orderBy: { name: "asc" } }),
    db.leaveBalance.findMany({ where: { companyId: tid, employeeId, year: currentYear }, include: { leaveType: true }, orderBy: { leaveType: { name: "asc" } } }),
    db.leaveRequest.findMany({
      where: { companyId: tid, employeeId },
      include: { leaveType: { select: { name: true, code: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  const leaveTypes = leaveTypeRows.map((lt) => ({ id: lt.id, code: lt.code, name: leaveTypeDisplayName(lt, isArabic), requiresDocument: lt.requiresDocument }));
  const leaveRequests = leaveRequestRows.map((lr) => ({
    ...lr,
    leaveType: { ...lr.leaveType, name: leaveTypeDisplayName(lr.leaveType, isArabic) },
    startLabel: formatDayKey(lr.startDate, locale),
    endLabel: formatDayKey(lr.endDate, locale),
  }));

  const requestStatusColor = (status: string) => {
    switch (status) {
      case "APPROVED": return "border-emerald-600/20 bg-emerald-50 text-emerald-800";
      case "REJECTED": return "bg-destructive/10 text-destructive border-destructive/20";
      case "PENDING": return "bg-amber-50 text-amber-700 border-amber-200";
      case "CANCELLED": return "bg-muted text-muted-foreground border-border";
      default: return "";
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={t("myLeaveTitle")}
        description={t("myLeaveSubtitle")}
        icon={PageIcon}
      />

      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">{t("leaveBalances", { year: currentYear })}</CardTitle>
        </CardHeader>
        <CardContent>
          {leaveBalances.length === 0 ? (
            <EmptyState title={t("noLeaveBalances")} icon={CalendarDays} />
          ) : (
            <div className="divide-y divide-border/60">
              {leaveBalances.map((lb) => (
                <div key={lb.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="font-medium text-foreground">{leaveTypeDisplayName(lb.leaveType, isArabic)}</p>
                    <p className="text-xs text-muted-foreground">{lb.leaveType.code}</p>
                  </div>
                  <div className="text-end text-xs">
                    <p className="font-medium text-foreground">{lb.remaining}/{lb.openingBalance + lb.accrued} {t("remainingCount")}</p>
                    <p className="text-muted-foreground">{t("usedLabel")} {lb.used} · {t("pendingLabel")} {lb.pending}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <MyLeaveClient leaveTypes={leaveTypes} leaveRequests={leaveRequests} />

      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">{t("myLeaveRequests")}</CardTitle>
        </CardHeader>
        <CardContent>
          {leaveRequests.length === 0 ? (
            <EmptyState title={t("noLeaveRequests")} icon={CalendarDays} />
          ) : (
            <div className="divide-y divide-border/60">
              {leaveRequests.map((lr) => (
                <div key={lr.id} className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                      <CalendarDays className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">{lr.leaveType.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {lr.startLabel} — {lr.endLabel} · {lr.daysCount} {lr.daysCount > 1 ? t("daysPlural") : t("day")}
                      </p>
                      {lr.reason && <p className="text-xs text-muted-foreground truncate max-w-[300px]">{lr.reason}</p>}
                    </div>
                  </div>
                  <Badge variant={lr.status === "APPROVED" ? "default" : "outline"} className={`text-xs ${requestStatusColor(lr.status)}`}>{getStatusLabel(lr.status, locale)}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

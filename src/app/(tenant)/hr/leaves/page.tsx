/** /hr/leaves — Leave Management dashboard with tabs: Requests, Balances, Types */
import { getStatusLabel } from "@/lib/status-labels";
import { formatDayKey, tenantToday } from "@/lib/time/tenant-time";
import { ensureCompanyLeaveBalances, ensureDefaultLeaveTypes } from "@/lib/hr/leave-balances";
import { leaveTypeDisplayName } from "@/lib/hr/leave-rules";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { hasHrPermission, getManagedBranchIds } from "@/lib/hr/permissions";
import { approveLeaveRequestAction, rejectLeaveRequestAction, cancelLeaveRequestAction, createLeaveTypeAction, deleteLeaveTypeAction, updateLeaveTypeAction } from "../actions";
import { CalendarDays, Download, Lock, Plus, CheckCircle2, XCircle, Clock, Trash2, Eye } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { DocumentLink } from "@/components/forms/DocumentLink";
import { PageHeader } from "@/components/app/PageHeader";
import { CalendarDays as PageIcon } from "lucide-react";
import { StatCard, StatGrid } from "@/components/app/StatCard";
import { CheckCircle2 as CheckCircle2Icon, Hourglass as HourglassIcon, Plane as PlaneIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";

export const dynamic = "force-dynamic";

export default async function HrLeavesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const statusLocale = await getLocale();
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const tid = session.tenantId;
  // Employees see this page only as a directorate manager: read-only, their directorate's people.
  let directorateFilter: { employee: { OR: Array<Record<string, unknown>> } } | null = null;
  if (session.role === "EMPLOYEE") {
    const scope = await getPermissionAccessScopes({ companyId: tid, userId: session.sub, legacyRole: session.role, permission: "leave.team.view" });
    if (!scope.divisionIds?.length) return <NoAccess />;
    directorateFilter = { employee: { OR: [{ divisionId: { in: scope.divisionIds } }, ...(scope.departmentIds.length ? [{ departmentId: { in: scope.departmentIds } }] : [])] } };
  }
  const { tab } = await searchParams;
  const t = await getTranslations("hrLeaves");
  const td = await getTranslations("documents");

  const featureCheck = await canUseHrFeature(tid, "hr_leave");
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

  // A directorate manager decides for their people, never for themselves.
  const canApprove = directorateFilter ? true : await hasHrPermission("APPROVE_LEAVE");
  const self = await db.employee.findFirst({ where: { companyId: tid, userId: session.sub }, select: { id: true } });
  const canManageTypes = await hasHrPermission("MANAGE_LEAVE_TYPES");
  const canExport = await hasHrPermission("EXPORT_HR_EXCEL");
  const isBranchManager = session.role === "BRANCH_MANAGER";
  const managedBranchIds = isBranchManager ? await getManagedBranchIds(session.sub, tid) : [];

  const isOwnerOrHr = session.role === "COMPANY_OWNER" || session.role === "HR_ADMIN";

  const branchFilter = directorateFilter ?? (isBranchManager && managedBranchIds.length > 0
    ? { employee: { branchId: { in: managedBranchIds } } }
    : {});

  const isArabic = statusLocale.startsWith("ar");
  const timeZone = await getCompanyTimeZone(tid);
  const today = tenantToday(timeZone);
  const currentYear = Number(today.ymd.slice(0, 4));
  // Companies created before default leave types existed get them now; every
  // active employee gets this year's balance rows for capped leave types.
  await ensureDefaultLeaveTypes(tid);
  await ensureCompanyLeaveBalances(tid, currentYear);

  const [leaveRequests, leaveTypes, leaveBalances] = await Promise.all([
    db.leaveRequest.findMany({
      where: { companyId: tid, ...branchFilter },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true, branch: { select: { name: true } } } },
        leaveType: { select: { name: true, code: true, paid: true, requiresDocument: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.leaveType.findMany({ where: { companyId: tid }, orderBy: { name: "asc" } }),
    db.leaveBalance.findMany({
      where: { companyId: tid, year: currentYear, ...branchFilter },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        leaveType: { select: { name: true, code: true } },
      },
      orderBy: { employee: { fullName: "asc" } },
    }),
  ]);

  const pendingCount = leaveRequests.filter((r) => r.status === "PENDING").length;
  const approvedCount = leaveRequests.filter((r) => r.status === "APPROVED").length;
  // Day key of the tenant's today (AttendanceDay.date is UTC midnight of the tenant date).
  const todayStart = today.key;
  const onLeaveToday = await db.attendanceDay.count({ where: { companyId: tid, date: todayStart, status: "LEAVE", ...(directorateFilter ?? (isBranchManager && managedBranchIds.length > 0 ? { branchId: { in: managedBranchIds } } : {})) } });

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
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title={t("title")}
        description={<>{t("pendingRequests", { count: pendingCount })} · {t("onLeaveToday", { count: onLeaveToday })}</>}
        icon={PageIcon}
        actions={
          <>
            <div className="flex items-center gap-2">
              {canExport && (
                <Link href="/api/tenant/hr/leaves/excel" className="ba-action ba-action--ghost">
                  <Download className="h-3.5 w-3.5" /> {t("exportExcel")}
                </Link>
              )}
            </div>
          </>
        }
      />

      <StatGrid columns={4}>
        <StatCard label={t("pendingCount")} value={pendingCount} icon={HourglassIcon} />
        <StatCard label={t("approvedAllTime")} value={approvedCount} icon={CheckCircle2Icon} />
        <StatCard label={t("onLeaveTodayCount")} value={onLeaveToday} icon={PlaneIcon} />
        <StatCard label={t("activeLeaveTypes")} value={leaveTypes.filter((lt) => lt.active).length} icon={PlaneIcon} />
      </StatGrid>

      <Tabs defaultValue={tab || "requests"} className="space-y-4">
        <TabsList>
          <TabsTrigger value="requests">{t("requestsTab")}</TabsTrigger>
          <TabsTrigger value="balances">{t("balancesTab")}</TabsTrigger>
          {isOwnerOrHr && <TabsTrigger value="types">{t("typesTab")}</TabsTrigger>}
        </TabsList>

        <TabsContent value="requests">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-foreground">{t("leaveRequests")}</CardTitle>
                <Link href="/hr/leaves/new" className="ba-action">
                  <Plus className="h-3.5 w-3.5" /> {t("newRequest")}
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {leaveRequests.length === 0 ? (
                <EmptyState title={t("noLeaves")} icon={CalendarDays} />
              ) : (
                <div className="divide-y divide-border/60">
                  {leaveRequests.map((lr) => (
                    <div key={lr.id} className="flex items-center justify-between px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                          <CalendarDays className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{lr.employee.fullName}</p>
                          <p className="text-xs text-muted-foreground">
                            {leaveTypeDisplayName(lr.leaveType, isArabic)} · {formatDayKey(lr.startDate, statusLocale)} — {formatDayKey(lr.endDate, statusLocale)} · {lr.daysCount} {lr.daysCount > 1 ? t("days") : t("day")}
                          </p>
                          {lr.reason && <p className="text-xs text-muted-foreground truncate max-w-[300px]">{lr.reason}</p>}
                          {lr.attachmentId ? (
                            <DocumentLink id={lr.attachmentId} label={td("view")} />
                          ) : lr.leaveType.requiresDocument ? (
                            <p className="text-xs font-medium text-amber-700">{td("missing")}</p>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={lr.status === "APPROVED" ? "default" : "outline"} className={`text-xs ${requestStatusColor(lr.status)}`}>{getStatusLabel(lr.status, statusLocale)}</Badge>
                        {canApprove && lr.status === "PENDING" && lr.employee.id !== self?.id && (
                          <div className="flex gap-1">
                            <form action={async () => { "use server"; await approveLeaveRequestAction(lr.id); }}>
                              <button type="submit" className="inline-flex items-center gap-1 rounded-md bg-brand-success px-2 py-1 text-xs font-medium text-white hover:bg-brand-success/90">
                                <CheckCircle2 className="h-3 w-3" /> {t("approve")}
                              </button>
                            </form>
                            <form action={async () => { "use server"; await rejectLeaveRequestAction(lr.id); }}>
                              <button type="submit" className="inline-flex items-center gap-1 rounded-md border border-destructive/30 px-2 py-1 text-xs font-medium text-destructive hover:bg-destructive/5">
                                <XCircle className="h-3 w-3" /> {t("reject")}
                              </button>
                            </form>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="balances">
          <Card className="border-border">
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("leaveBalances", { year: currentYear })}</CardTitle></CardHeader>
            <CardContent>
              {leaveBalances.length === 0 ? (
                <EmptyState title={t("noLeaves")} icon={CalendarDays} />
              ) : (
                <div className="divide-y divide-border/60">
                  {leaveBalances.map((lb) => (
                    <div key={lb.id} className="flex items-center justify-between px-4 py-3">
                      <div>
                        <p className="font-medium text-foreground">{lb.employee.fullName} ({lb.employee.employeeCode})</p>
                        <p className="text-xs text-muted-foreground">{leaveTypeDisplayName(lb.leaveType, isArabic)} ({lb.leaveType.code})</p>
                      </div>
                      <div className="text-end text-xs">
                        <p className="font-medium text-foreground">{t("remaining", { remaining: lb.remaining, total: lb.openingBalance + lb.accrued })}</p>
                        <p className="text-muted-foreground">{t("used")}: {lb.used} · {t("pending")}: {lb.pending}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {isOwnerOrHr && (
          <TabsContent value="types">
            <Card className="border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold text-foreground">{t("leaveTypesTitle")}</CardTitle>
              </CardHeader>
              <CardContent>
                {canManageTypes && (
                  <Card className="border-border p-4 mb-4">
                    <h3 className="mb-3 text-xs font-semibold text-foreground">{t("addLeaveType")}</h3>
                    <form action={async (formData: FormData) => { "use server"; await createLeaveTypeAction({}, formData); }} className="flex flex-wrap gap-2 items-end">
                      <div className="flex-1 min-w-[120px]">
                        <Label htmlFor="lt-name" className="sr-only">{t("employee")}</Label>
                        <Input id="lt-name" name="name" required placeholder={t("namePlaceholder")} className="h-8 text-xs" />
                      </div>
                      <div className="w-24">
                        <Label htmlFor="lt-code" className="sr-only">{t("codePlaceholder")}</Label>
                        <Input id="lt-code" name="code" required placeholder={t("codePlaceholder")} className="h-8 text-xs" />
                      </div>
                      <div className="w-32">
                        <Label htmlFor="lt-days" className="sr-only">{t("daysCount")}</Label>
                        <Input id="lt-days" name="annualAllowanceDays" type="number" min="0" defaultValue="0" className="h-8 text-xs" />
                      </div>
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <input type="checkbox" name="paid" defaultChecked className="h-3.5 w-3.5" /> {t("paid")}
                      </label>
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <input type="checkbox" name="requiresApproval" defaultChecked className="h-3.5 w-3.5" /> {t("requiresApproval")}
                      </label>
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground" title={td("requiresDocumentHint")}>
                        <input type="checkbox" name="requiresDocument" className="h-3.5 w-3.5" /> {td("requiresDocument")}
                      </label>
                      <Button type="submit" size="sm" className="h-8">{t("add")}</Button>
                    </form>
                  </Card>
                )}

                {leaveTypes.length === 0 ? (
                  <EmptyState title={t("noLeaves")} icon={CalendarDays} />
                ) : (
                  <div className="divide-y divide-border/60">
                    {leaveTypes.map((lt) => (
                      <div key={lt.id} className="flex items-center justify-between px-4 py-3">
                        <div>
                          <p className="font-medium text-foreground">{leaveTypeDisplayName(lt, isArabic)} <span className="text-xs text-muted-foreground">({lt.code})</span></p>
                          <p className="text-xs text-muted-foreground">
                            {t("daysPerYear", { count: lt.annualAllowanceDays })} · {lt.paid ? t("paid") : t("unpaid")} · {lt.requiresApproval ? t("requiresApproval") : t("autoApprove")} · {lt.carryForwardAllowed ? t("carryForward") : t("noCarryForward")}
                            {lt.requiresDocument ? ` · ${td("requiresDocument")}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {!lt.active && <Badge variant="outline" className="text-xs">{t("inactive")}</Badge>}
                          {canManageTypes && (
                            <form action={async () => { "use server"; await updateLeaveTypeAction(lt.id, { requiresDocument: !lt.requiresDocument }); }}>
                              <button type="submit" className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-muted" title={td("requiresDocumentHint")}>
                                {lt.requiresDocument ? td("turnOff") : td("turnOn")}
                              </button>
                            </form>
                          )}
                          {canManageTypes && (
                            <form action={async () => { "use server"; await deleteLeaveTypeAction(lt.id); }}>
                              <button type="submit" className="inline-flex items-center rounded-md p-1 text-destructive hover:bg-destructive/5">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </form>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

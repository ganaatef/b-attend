/** /dashboard — customer owner/HR/manager operational dashboard */
import Link from "next/link";
import { tenantToday } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { db } from "@/lib/db";
import { recordAbsencesSoon } from "@/lib/attendance/record-absences";
import { getSession } from "@/lib/auth/session";
import { getEffectivePermissions, getPermissionAccessScopes, type PermissionAccessScopes } from "@/lib/auth/authorization";
import { onboardingProgress } from "@/lib/onboarding/progress";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubscriptionBadge } from "@/components/badges/StatusBadges";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { Users, Building2, CalendarClock, CheckCircle2, AlertCircle, Clock, FileBarChart, Rocket } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { employeeDisplayName } from "@/lib/employee-display";
import { cn } from "@/lib/utils";
import { Aurora } from "@/components/marketing/Aurora";
import { CountUp } from "@/components/motion/CountUp";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

function hasAnyScope(scopes: PermissionAccessScopes) {
  return scopes.tenant || scopes.self || scopes.branchIds.length > 0 || scopes.departmentIds.length > 0 || (scopes.divisionIds?.length ?? 0) > 0 || (scopes.employeeIds?.length ?? 0) > 0;
}

function employeeScopeFilter(scopes: PermissionAccessScopes, userId: string): any {
  if (scopes.tenant) return {};
  const or: any[] = [];
  if (scopes.branchIds.length > 0) or.push({ branchId: { in: scopes.branchIds } });
  if (scopes.departmentIds.length > 0) or.push({ departmentId: { in: scopes.departmentIds } });
  if (scopes.divisionIds?.length) or.push({ divisionId: { in: scopes.divisionIds } });
  if (scopes.employeeIds?.length) or.push({ id: { in: scopes.employeeIds } });
  if (scopes.self) or.push({ userId });
  return or.length > 0 ? { OR: or } : { id: "__no_access__" };
}

function employeeRelationScopeFilter(scopes: PermissionAccessScopes, userId: string): any {
  if (scopes.tenant) return {};
  const or: any[] = [];
  if (scopes.branchIds.length > 0) or.push({ branchId: { in: scopes.branchIds } });
  if (scopes.departmentIds.length > 0) or.push({ employee: { departmentId: { in: scopes.departmentIds } } });
  if (scopes.divisionIds?.length) or.push({ employee: { divisionId: { in: scopes.divisionIds } } });
  if (scopes.employeeIds?.length) or.push({ employeeId: { in: scopes.employeeIds } });
  if (scopes.self) or.push({ employee: { userId } });
  return or.length > 0 ? { OR: or } : { id: "__no_access__" };
}

export default async function DashboardPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const tid = session.tenantId;
  recordAbsencesSoon(session.tenantId);

  const t = await getTranslations("dashboard");
  const tSub = await getTranslations("subscription");
  const locale = await getLocale();

  const [employeeScopes, scheduleScopes, attendanceScopes, approvalScopes] = await Promise.all([
    getPermissionAccessScopes({ companyId: tid, userId: session.sub, legacyRole: session.role, permission: "employees.view" }),
    getPermissionAccessScopes({ companyId: tid, userId: session.sub, legacyRole: session.role, permission: "schedules.team.view" }),
    getPermissionAccessScopes({ companyId: tid, userId: session.sub, legacyRole: session.role, permission: "attendance.team.view" }),
    getPermissionAccessScopes({ companyId: tid, userId: session.sub, legacyRole: session.role, permission: "attendance.approve" }),
  ]);

  // Employee self-service identities do not receive this managerial dashboard.
  if (![employeeScopes, scheduleScopes, attendanceScopes, approvalScopes].some(hasAnyScope)) return <NoAccess />;

  const employeeFilter = employeeScopeFilter(employeeScopes, session.sub);
  const scheduleFilter = employeeRelationScopeFilter(scheduleScopes, session.sub);
  const attendanceFilter = employeeRelationScopeFilter(attendanceScopes, session.sub);
  const approvalFilter = employeeRelationScopeFilter(approvalScopes, session.sub);

  // Schedules are keyed by tenant date; punches are instants inside the tenant's local day.
  const { key: today, nextKey: tomorrow, bounds: todayBounds } = tenantToday(await getCompanyTimeZone(tid));

  const [
    employees, visibleEmployees, policies, schedulesToday, punchesToday,
    pendingApprovals, recentExceptions, tenant, subscription, currentUser,
  ] = await Promise.all([
    db.employee.count({ where: { companyId: tid, deletedAt: null, status: "ACTIVE", ...employeeFilter } }),
    db.employee.findMany({
      where: { companyId: tid, deletedAt: null, status: "ACTIVE", ...employeeFilter },
      select: { branchId: true, departmentId: true },
    }),
    db.shiftPolicy.count({ where: { companyId: tid } }),
    db.schedule.count({ where: { companyId: tid, date: { gte: today, lt: tomorrow }, ...scheduleFilter } }),
    db.punch.count({ where: { companyId: tid, timestamp: { gte: todayBounds.start, lt: todayBounds.end }, ...attendanceFilter } }),
    db.approvalRequest.count({ where: { companyId: tid, status: "PENDING", ...approvalFilter } }),
    db.punch.findMany({
      where: {
        companyId: tid,
        timestamp: { gte: todayBounds.start, lt: todayBounds.end },
        status: "NEEDS_APPROVAL",
        ...attendanceFilter,
      },
      include: { employee: true, branch: true },
      take: 5,
      orderBy: { timestamp: "desc" },
    }),
    db.tenant.findUnique({ where: { id: tid } }),
    db.subscription.findUnique({ where: { tenantId: tid }, include: { plan: true } }),
    db.user.findUnique({ where: { id: session.sub } }),
  ]);

  // Owners and admins who can finish company setup see a shortcut to the wizard until it is done.
  const permissions = await getEffectivePermissions({ companyId: tid, userId: session.sub, legacyRole: session.role });
  let setup: ReturnType<typeof onboardingProgress> | null = null;
  if (permissions.includes("company.settings.manage")) {
    const [settingsCount, branchCount, departmentCount, policyCount, employeeCount, scheduleCount] = await Promise.all([
      db.companySettings.count({ where: { companyId: tid } }),
      db.branch.count({ where: { companyId: tid, deletedAt: null } }),
      db.department.count({ where: { companyId: tid } }),
      db.shiftPolicy.count({ where: { companyId: tid } }),
      db.employee.count({ where: { companyId: tid, deletedAt: null } }),
      db.schedule.count({ where: { companyId: tid } }),
    ]);
    const progress = onboardingProgress({
      hasSettings: settingsCount > 0,
      branches: branchCount,
      departments: departmentCount,
      policies: policyCount,
      employees: employeeCount,
      schedules: scheduleCount,
    });
    if (!progress.complete) setup = progress;
  }

  const branches = new Set(visibleEmployees.map((employee) => employee.branchId).filter(Boolean)).size;
  const departments = new Set(visibleEmployees.map((employee) => employee.departmentId).filter(Boolean)).size;
  const displayName = locale === "ar" ? (currentUser?.name || session.name) : session.name;

  const canOpenLive = hasAnyScope(attendanceScopes);
  const canReviewMissions = hasAnyScope({ ...approvalScopes, self: false });
  // The approvals inbox still uses legacy role/managed-branch filtering. Only
  // link it here when the queue and the dashboard's approval scope coincide.
  const canOpenApprovalInbox = session.role === "COMPANY_OWNER" && approvalScopes.tenant;
  const reviewLinks = [
    ...(canOpenLive ? [{ href: "/live", label: t("actionLive") }] : []),
    ...(canOpenApprovalInbox ? [{ href: "/approvals?status=PENDING", label: t("actionApprovals") }] : []),
    ...(canReviewMissions ? [{ href: "/missions?status=PENDING", label: t("actionMissions") }] : []),
  ];

  const cards = [
    { label: t("activeEmployees"), value: employees, icon: Users, sub: `${t("branchCountShort", { count: branches })} · ${t("departmentCountShort", { count: departments })}` },
    { label: t("scheduledToday"), value: schedulesToday, icon: CalendarClock, sub: t("policyCountShort", { count: policies }) },
    { label: t("clockActionsToday"), value: punchesToday, icon: Clock, sub: t("punchesRecorded") },
    { label: t("pendingApprovals"), value: pendingApprovals, icon: AlertCircle, sub: t("awaitingReview"), highlight: pendingApprovals > 0 },
  ];

  const tenantName = locale === "ar" ? (tenant?.nameAr || tenant?.name) : tenant?.name;
  const planName = locale === "ar" ? (subscription?.plan.nameAr || subscription?.plan.name) : subscription?.plan.name;
  const quickLinks = [
    { href: "/live", icon: Building2, label: t("liveAtt") },
    { href: "/employees", icon: Users, label: t("employees") },
    { href: "/schedules", icon: CalendarClock, label: t("schedules") },
    { href: "/reports", icon: FileBarChart, label: t("reports") },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="ba-ink ba-enter relative isolate overflow-hidden rounded-2xl px-5 py-6 shadow-[0_24px_48px_-28px_rgba(11,37,69,0.7)] sm:px-7">
        <Aurora still grid={false} />
        <div className="relative z-10">
          <h1 className="text-xl font-bold text-white sm:text-2xl">{t("welcome", { name: displayName })}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-300">
            <span>{tenantName}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>{planName} {t("plan")}</span>
            {subscription && <SubscriptionBadge status={subscription.status} />}
          </p>
        </div>
      </div>

      {reviewLinks.length > 0 ? (
        <Card className="ba-enter border-amber-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertCircle aria-hidden="true" className="size-4 shrink-0 text-amber-700" />
              {t("actionTitle")}
            </CardTitle>
            <p className="text-sm text-muted-foreground">{t("actionDescription")}</p>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {reviewLinks.map(({ href, label }) => (
                <li key={href}>
                  <Button asChild variant="outline" className="min-h-11 w-full justify-start sm:w-auto">
                    <Link href={href}>{label}</Link>
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {setup ? (
        <Card className="ba-enter border-primary/30 bg-gradient-to-br from-primary/[0.06] to-brand-accent/[0.06]" style={{ "--d": "60ms" } as React.CSSProperties}>
          <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-start gap-3">
              <div className="rounded-xl bg-gradient-to-br from-[#0b2545] to-[#1e88e5] p-2.5 text-white shadow-md shadow-sky-700/25"><Rocket className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground">{t("setupTitle")}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{t("setupProgress", { done: setup.done, total: setup.total })}</p>
                <div className="mt-2 h-2 w-full max-w-sm overflow-hidden rounded-full bg-muted">
                  <div className="ba-grow-x h-full rounded-full bg-gradient-to-r from-[#1e88e5] to-[#22d3ee] rtl:bg-gradient-to-l" style={{ width: `${Math.round((setup.done / setup.total) * 100)}%`, "--d": "300ms" } as React.CSSProperties} />
                </div>
              </div>
            </div>
            <Button asChild className="ba-btn-glow rounded-xl shadow-[0_10px_30px_-10px_rgba(30,136,229,0.8)]">
              <Link href="/onboarding">{t("setupCta")}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c, i) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="ba-enter" style={{ "--d": `${100 + i * 60}ms` } as React.CSSProperties}>
              <Card className={cn("ba-hover-lift h-full gap-2 hover:shadow-[var(--shadow-lift)]", c.highlight ? "border-amber-300 bg-amber-50/60" : "border-border/80")}>
                <CardHeader className="pb-0">
                  <div className="flex items-center justify-between gap-3">
                    <CardTitle className="text-sm font-semibold text-muted-foreground">{c.label}</CardTitle>
                    <span
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-md",
                        c.highlight
                          ? "bg-gradient-to-br from-amber-500 to-orange-500 shadow-amber-500/25"
                          : "bg-gradient-to-br from-[#0b2545] to-[#1e88e5] shadow-sky-700/25",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-bold tracking-tight text-foreground">
                    <CountUp value={c.value} duration={1.1} />
                  </p>
                  <p className="mt-1 text-[13px] text-muted-foreground">{c.sub}</p>
                </CardContent>
              </Card>
            </div>
          );
        })}
      </div>

      <div className="ba-stagger grid gap-4 lg:grid-cols-2">
        <Card className="ba-enter" style={{ "--d": "340ms" } as React.CSSProperties}>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold text-foreground">{t("recentExceptions")}</CardTitle>
              <Link href="/live" className="rounded text-xs font-semibold text-[#0b5cab] hover:underline">{t("liveAttendance")}</Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentExceptions.length === 0 ? (
              <EmptyState title={t("noExceptions")} icon={CheckCircle2} />
            ) : (
              <div className="space-y-2">
                {recentExceptions.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-lg border border-border/80 bg-card px-3 py-2 text-sm transition-colors hover:bg-muted/40">
                    <div>
                      <p className="font-medium text-foreground">{employeeDisplayName(p.employee, locale)}</p>
                      <p className="text-xs text-muted-foreground">{p.branch?.name}</p>
                    </div>
                    <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs text-amber-800">
                      {p.insideGeofence
                        ? (locale === "ar" ? "يحتاج مراجعة الثقة" : "Trust review")
                        : `${p.distanceMeters ?? 0}m`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="ba-enter" style={{ "--d": "400ms" } as React.CSSProperties}>
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("quickLinks")}</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            {quickLinks.map((q) => {
              const Icon = q.icon;
              return (
                <Link
                  key={q.href}
                  href={q.href}
                  className="ba-hover-lift group flex flex-col gap-2 rounded-xl border border-border/80 bg-card p-3.5 text-sm hover:border-brand-accent/40"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-accent/10 text-[#0b5cab] transition-colors group-hover:bg-brand-accent group-hover:text-white">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="font-medium text-foreground">{q.label}</span>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

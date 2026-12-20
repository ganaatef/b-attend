/** /missions — off-site work days (مأمورية): employees ask, managers decide. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import type { Prisma } from "@prisma/client";
import { MapPin, Plane } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission, getPermissionAccessScopes } from "@/lib/auth/authorization";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { getStatusLabel } from "@/lib/status-labels";
import { formatDayKey, tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { canCancelMission } from "@/lib/attendance/mission-rules";
import { CancelMissionButton, DecideMissionForm, MissionRequestForm } from "./MissionForms";

export const dynamic = "force-dynamic";

const STATUSES = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;

function statusClass(status: string) {
  if (status === "PENDING") return "bg-amber-100 text-amber-800 border-transparent";
  if (status === "APPROVED") return "bg-brand-success text-white border-transparent";
  if (status === "REJECTED") return "bg-destructive/10 text-destructive border-transparent";
  return "";
}

export default async function MissionsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return null;
  const tid = session.tenantId;
  const t = await getTranslations("missions");
  const locale = await getLocale();
  const dateLocale = locale === "ar" ? "ar-EG" : "en-US";
  const params = await searchParams;
  const status = (STATUSES as readonly string[]).includes(params.status ?? "") ? params.status! : "PENDING";
  const todayYmd = tenantYmd(new Date(), await getCompanyTimeZone(tid));

  const employee = await db.employee.findFirst({
    where: { companyId: tid, userId: session.sub, deletedAt: null },
    select: { id: true, branchId: true, departmentId: true, userId: true },
  });
  const [selfAccess, scopes] = await Promise.all([
    employee
      ? evaluatePermission({ companyId: tid, userId: session.sub, legacyRole: session.role, permission: "attendance.self.request", scope: { branchId: employee.branchId, departmentId: employee.departmentId, targetUserId: employee.userId } })
      : Promise.resolve({ allowed: false }),
    getPermissionAccessScopes({ companyId: tid, userId: session.sub, legacyRole: session.role, permission: "attendance.approve" }),
  ]);
  const canDecide = scopes.tenant || scopes.branchIds.length > 0 || scopes.departmentIds.length > 0;

  // Missions this user may decide: their approval scope, never their own.
  let teamWhere: Prisma.MissionRequestWhereInput | null = null;
  if (canDecide) {
    const scopeFilter: Prisma.EmployeeWhereInput = scopes.tenant
      ? {}
      : { OR: [{ branchId: { in: scopes.branchIds } }, { departmentId: { in: scopes.departmentIds } }] };
    teamWhere = {
      companyId: tid,
      status: status as (typeof STATUSES)[number],
      employee: { ...scopeFilter, ...(employee ? { id: { not: employee.id } } : {}) },
    };
  }

  const [own, team] = await Promise.all([
    employee ? db.missionRequest.findMany({ where: { companyId: tid, employeeId: employee.id }, orderBy: { date: "desc" }, take: 30 }) : Promise.resolve([]),
    teamWhere
      ? db.missionRequest.findMany({ where: teamWhere, include: { employee: { select: { id: true, fullName: true, employeeCode: true, branch: { select: { name: true } } } } }, orderBy: { date: status === "PENDING" ? "asc" : "desc" }, take: 100 })
      : Promise.resolve([]),
  ]);

  const dates = (m: { date: Date; endDate: Date | null }) => (
    <bdi dir="ltr">
      {formatDayKey(m.date, dateLocale, { weekday: "short", day: "numeric", month: "short" })}
      {m.endDate ? ` – ${formatDayKey(m.endDate, dateLocale, { weekday: "short", day: "numeric", month: "short" })}` : ""}
    </bdi>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-lg font-bold text-foreground">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {canDecide && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold text-foreground">{t("teamTitle")}</CardTitle>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {STATUSES.map((s) => (
                <Link key={s} href={`/missions?status=${s}`} className={`rounded-md px-3 py-1.5 text-xs font-medium ${s === status ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground hover:bg-muted"}`}>
                  {getStatusLabel(s, locale)}
                </Link>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {team.length === 0 ? <EmptyState title={t("noTeamMissions")} icon={Plane} /> : (
              <ul className="space-y-2">
                {team.map((m) => (
                  <li key={m.id} className="rounded-xl border border-border/70 bg-card/60 p-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link href={`/employees/${m.employee.id}`} className="font-medium text-foreground hover:text-brand-accent">{m.employee.fullName}</Link>
                        <p className="text-xs text-muted-foreground">{m.employee.employeeCode} · {m.employee.branch?.name ?? "—"}</p>
                      </div>
                      <Badge variant="outline" className={`text-xs ${statusClass(m.status)}`}>{getStatusLabel(m.status, locale)}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-foreground">{dates(m)}</p>
                    {m.location && <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" /> {m.location}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">{m.reason}</p>
                    {m.decisionNotes && <p className="mt-1 text-xs text-foreground">{t("managerNotes")} {m.decisionNotes}</p>}
                    {m.status === "PENDING" && <div className="mt-2"><DecideMissionForm missionId={m.id} /></div>}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {employee && selfAccess.allowed && (
        <>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-foreground">{t("newTitle")}</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">{t("newDesc")}</p>
            </CardHeader>
            <CardContent><MissionRequestForm today={todayYmd} /></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("myTitle")}</CardTitle></CardHeader>
            <CardContent>
              {own.length === 0 ? <EmptyState title={t("noMissions")} icon={Plane} /> : (
                <ul className="space-y-2">
                  {own.map((m) => (
                    <li key={m.id} className="rounded-xl border border-border/70 bg-card/60 p-3 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-foreground">{dates(m)}</p>
                        <Badge variant="outline" className={`text-xs ${statusClass(m.status)}`}>{getStatusLabel(m.status, locale)}</Badge>
                      </div>
                      {m.location && <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" /> {m.location}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">{m.reason}</p>
                      {m.decisionNotes && <p className="mt-1 text-xs text-foreground">{t("managerNotes")} {m.decisionNotes}</p>}
                      {canCancelMission({ status: m.status, startYmd: ymdFromDayKey(m.date) }, todayYmd) && <div className="mt-1"><CancelMissionButton missionId={m.id} /></div>}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {!canDecide && !(employee && selfAccess.allowed) && (
        <Card><CardContent className="py-6"><p className="text-center text-sm text-muted-foreground">{t("noLinkedEmployee")}</p></CardContent></Card>
      )}
    </div>
  );
}

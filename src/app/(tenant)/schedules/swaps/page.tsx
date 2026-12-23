/** /schedules/swaps — shift swaps colleagues agreed on, waiting for a manager. */
import { getLocale, getTranslations } from "next-intl/server";
import { Repeat as PageIcon } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getPermissionAccessScopes } from "@/lib/auth/authorization";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/app/PageHeader";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { formatDayKey, formatTenantTime } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { hasTeamAccess } from "@/lib/auth/employee-directory-scope";
import { swapInScope } from "@/lib/schedules/shift-swaps";
import { SwapDecision } from "./SwapDecision";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function ShiftSwapsPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const t = await getTranslations("shiftSwaps");
  const locale = await getLocale();
  const companyId = session.tenantId;
  const scopes = await getPermissionAccessScopes({ companyId, userId: session.sub, legacyRole: session.role, permission: "schedules.manage" });
  if (!hasTeamAccess(scopes)) return <div className="p-4 text-sm text-muted-foreground">{t("forbidden")}</div>;
  const timeZone = await getCompanyTimeZone(companyId);
  const dtLocale = locale === "ar" ? "ar-EG" : "en-GB";

  const swaps = await db.shiftSwapRequest.findMany({
    where: { companyId, status: { in: ["PENDING_MANAGER", "APPROVED", "REJECTED", "EXPIRED"] } },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  const scheduleIds = swaps.flatMap((s) => [s.requesterScheduleId, s.targetScheduleId].filter(Boolean) as string[]);
  const [schedules, employees] = await Promise.all([
    db.schedule.findMany({ where: { companyId, id: { in: scheduleIds } }, select: { id: true, date: true, expectedStart: true, expectedEnd: true, branchId: true, branch: { select: { name: true } } } }),
    db.employee.findMany({ where: { companyId, id: { in: swaps.flatMap((s) => [s.requesterEmployeeId, s.targetEmployeeId]) } }, select: { id: true, fullName: true } }),
  ]);
  const visible = swaps.filter((s) => {
    const branchId = schedules.find((row) => row.id === s.requesterScheduleId)?.branchId;
    return swapInScope(scopes, branchId, s.requesterEmployeeId);
  });
  const name = (id: string) => employees.find((e) => e.id === id)?.fullName ?? "—";
  const shiftText = (id: string | null) => {
    const s = schedules.find((row) => row.id === id);
    if (!s) return "—";
    const day = formatDayKey(s.date, dtLocale, { weekday: "short", day: "numeric", month: "short" });
    const time = s.expectedStart && s.expectedEnd ? `${formatTenantTime(s.expectedStart, timeZone, dtLocale)}–${formatTenantTime(s.expectedEnd, timeZone, dtLocale)}` : "";
    return `${day} ${time}`;
  };
  const pending = visible.filter((s) => s.status === "PENDING_MANAGER");
  const done = visible.filter((s) => s.status !== "PENDING_MANAGER").slice(0, 30);

  const row = (s: (typeof swaps)[number], decide: boolean) => (
    <div key={s.id} className="space-y-2 rounded-xl border border-border/70 bg-card px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">
          {s.targetScheduleId ? t("exchangeLine", { a: name(s.requesterEmployeeId), b: name(s.targetEmployeeId) }) : t("coverLine", { a: name(s.requesterEmployeeId), b: name(s.targetEmployeeId) })}
        </p>
        <Badge variant="outline">{t(`status_${s.status}`)}</Badge>
      </div>
      <p className="text-sm text-muted-foreground" dir="auto">{name(s.requesterEmployeeId)}: <bdi>{shiftText(s.requesterScheduleId)}</bdi></p>
      {s.targetScheduleId ? <p className="text-sm text-muted-foreground" dir="auto">{name(s.targetEmployeeId)}: <bdi>{shiftText(s.targetScheduleId)}</bdi></p> : null}
      {s.reason ? <p className="text-sm text-foreground">{t("reasonLabel")} {s.reason}</p> : null}
      {s.managerNotes ? <p className="text-sm text-foreground">{t("notesLabel")} {s.managerNotes}</p> : null}
      {decide ? <SwapDecision swapId={s.id} /> : null}
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("title")} description={t("subtitle")} icon={PageIcon} back={{ href: "/schedules", label: t("back") }} />
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base font-semibold">{t("waiting")}</CardTitle></CardHeader>
        <CardContent className="space-y-2">{pending.length === 0 ? <EmptyState title={t("none")} /> : pending.map((s) => row(s, true))}</CardContent>
      </Card>
      {done.length > 0 ? (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base font-semibold">{t("recent")}</CardTitle></CardHeader>
          <CardContent className="space-y-2">{done.map((s) => row(s, false))}</CardContent>
        </Card>
      ) : null}
    </div>
  );
}

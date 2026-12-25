/** /approvals/[id] — detail + approve/reject form */
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { legacyLeaveRange, workedDayLabels } from "@/lib/hr/worked-leave-days";
import { DecideForm } from "./DecideForm";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { formatDateTime } from "@/lib/utils";
import { getTenantTimeZone } from "@/lib/auth/tenant";
import { formatDayKey, formatTenantTime, normalizeDayKey, shiftPunchWindow, tenantDayBounds, tenantToday, wallTime, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { displayApprovalType, displayPunchType } from "@/lib/locale-display";
import { PageHeader } from "@/components/app/PageHeader";
import { CLOCK_FIX_TYPES, resolveClockFix } from "@/lib/attendance/clock-fix-decisions";
import { overtimeDeciderRole, overtimeRequestPolicy } from "@/lib/attendance/overtime-requests";
import { CheckSquare as PageIcon } from "lucide-react";
import { evaluatePermission } from "@/lib/auth/authorization";
import { getManagedBranchIds } from "@/lib/hr/permissions";
import { employeeLoginUserIds } from "@/lib/attendance/overtime-requests";
import { legacyApprovalPermission } from "@/lib/approvals/legacy-scope";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

export default async function ApprovalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTranslations("approvals");
  const locale = await getLocale();
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  const timeZone = await getTenantTimeZone(session.tenantId);
  const { id } = await params;
  const req = await db.approvalRequest.findFirst({
    where: { id, companyId: session.tenantId },
    include: { employee: { include: { branch: true } }, branch: true },
  });
  if (!req) notFound();
  // The historical request's branch and its specific permission must match
  // the server decision, not just the employee's present attendance scope.
  const branchId = req.branchId ?? req.employee?.branchId ?? null;
  const authorization = req.employee ? await evaluatePermission({
    companyId: session.tenantId, userId: session.sub, legacyRole: session.role,
    permission: legacyApprovalPermission(req.type),
    scope: { branchId, departmentId: req.employee.departmentId, divisionId: req.employee.divisionId, targetEmployeeId: req.employee.id, targetUserId: req.employee.userId },
  }) : null;
  const inScope = authorization?.allowed === true && (authorization.source !== "legacy" || session.role !== "BRANCH_MANAGER" || (branchId !== null && (await getManagedBranchIds(session.sub, session.tenantId)).includes(branchId)));
  const isSubject = req.employee ? (await employeeLoginUserIds(session.tenantId, req.employeeId, req.employee.userId)).includes(session.sub) : false;
  const isOwn = req.requestedById === session.sub || isSubject;
  if (!inScope && !isOwn) notFound();

  const isOvertime = req.type === "OVERTIME";
  const overtimeSettings = isOvertime
    ? await db.companySettings.findUnique({ where: { companyId: session.tenantId }, select: { overtimeApproverLevel: true, overtimeApprovalSteps: true } })
    : null;
  const overtimePolicy = overtimeRequestPolicy(overtimeSettings);
  const overtimeDecider = isOvertime && req.employee
    ? await overtimeDeciderRole({
        companyId: session.tenantId,
        actorUserId: session.sub,
        actorRole: session.role,
        policy: overtimePolicy,
        step: req.approvalStep,
        employee: { id: req.employee.id, userId: req.employee.userId, branchId: req.employee.branchId, departmentId: req.employee.departmentId },
        requestedById: req.requestedById,
        requestBranchId: req.branchId,
      })
    : null;
  const overtimeBlock = overtimeDecider && !overtimeDecider.ok ? overtimeDecider.block : null;
  const twoStep = isOvertime && overtimePolicy.steps === 2;
  const canDecide = isOvertime
    ? overtimeDecider?.ok === true
    : inScope && !isOwn;
  const deciderId = req.approvedById ?? req.rejectedById;
  const [requester, decider, firstApprover] = await Promise.all([
    req.requestedById ? db.user.findFirst({ where: { id: req.requestedById, companyId: session.tenantId }, select: { name: true } }) : null,
    deciderId ? db.user.findFirst({ where: { id: deciderId, companyId: session.tenantId }, select: { name: true } }) : null,
    req.firstApprovedById ? db.user.findFirst({ where: { id: req.firstApprovedById, companyId: session.tenantId }, select: { name: true } }) : null,
  ]);
  const dtLocale = locale === "ar" ? "ar-EG" : "en-GB";
  // Approval cycle shown as steps: manager, then HR (two-step companies).
  type StepState = "done" | "current" | "rejected" | "skipped" | "waiting";
  const managerState: StepState = req.firstApprovedById
    ? "done"
    : req.status === "PENDING" ? "current"
    : req.status === "REJECTED" ? "rejected"
    : req.status === "APPROVED" ? "skipped" : "waiting";
  const hrState: StepState = req.status === "APPROVED"
    ? "done"
    : req.status === "REJECTED" && req.firstApprovedById ? "rejected"
    : req.status === "PENDING" && req.approvalStep >= 2 ? "current" : "waiting";
  const decidedAt = req.approvedAt ?? req.rejectedAt;
  let overtime: { shiftEnd: string | null; clockOut: string | null; source: string | null } = { shiftEnd: null, clockOut: null, source: null };
  if (isOvertime && req.requestedData) {
    try {
      const data = JSON.parse(req.requestedData) as { shiftEnd?: string | null; clockOut?: string | null; source?: string };
      overtime = { shiftEnd: data.shiftEnd ?? null, clockOut: data.clockOut ?? null, source: data.source ?? null };
    } catch {
      // Legacy free-form overtime request.
    }
  }
  const timeOf = (iso: string | null) => (iso ? formatTenantTime(new Date(iso), timeZone, locale === "ar" ? "ar-EG" : "en-GB") : "—");
  // What approving would record: the full date and time, and the hours since clock-in.
  const legacyLeaveBlocked = req.type === "LEAVE_REQUEST";
  const unlinkedPunchBlocked = ["ATTENDANCE_ADJUSTMENT", "OUTSIDE_GEOFENCE"].includes(req.type) && !req.relatedPunchId;
  const isClockFix = (CLOCK_FIX_TYPES as readonly string[]).includes(req.type);
  const clockFix = isClockFix
    ? await resolveClockFix({ companyId: session.tenantId, request: req, timeZone }).catch(() => null)
    : null;
  const claimedMinutes = clockFix?.type === "CLOCK_OUT" && clockFix.at && clockFix.clockIn
    ? Math.round((clockFix.at.getTime() - clockFix.clockIn.getTime()) / 60_000) : null;
  const worked = req.type === "LEAVE_REQUEST" && req.status === "PENDING" ? (await workedDayLabels(session.tenantId, [legacyLeaveRange(req)], locale)).get(req.id) : null;
  let requested: Record<string, unknown> = {};
  if (req.requestedData && !isOvertime && !clockFix) {
    try { requested = JSON.parse(req.requestedData) ?? {}; } catch { /* legacy text */ }
  }
  const requestedLines = [
    typeof requested.dateTo === "string" ? t("requestedUntil", { date: requested.dateTo }) : null,
    typeof requested.fromTime === "string" ? t("requestedFrom", { time: wallTime(requested.fromTime, dtLocale) }) : null,
    typeof requested.toTime === "string" ? t("requestedTo", { time: wallTime(requested.toTime, dtLocale) }) : null,
  ].filter(Boolean);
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
          <Badge variant={req.status === "PENDING" ? "secondary" : req.status === "APPROVED" ? "default" : req.status === "REJECTED" ? "destructive" : "outline"} className={req.status === "PENDING" ? "border-amber-600/25 bg-amber-50 text-amber-900" : req.status === "APPROVED" ? "border-emerald-600/20 bg-emerald-50 text-emerald-800" : "text-xs"}>{getStatusLabel(req.status, locale)}</Badge>
          {req.date && <span className="text-xs text-muted-foreground">{t("forLabel")} {formatDayKey(req.date, locale === "ar" ? "ar-EG" : "en-GB", { year: "numeric", month: "long", day: "numeric" })}</span>}
        </div>
      </PageHeader>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("requestDetails")}</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div><span className="text-muted-foreground">{t("employeeLabel")}</span> <span className="font-medium text-foreground">{req.employee?.fullName}</span></div>
          <div><span className="text-muted-foreground">{t("branchLabel")}</span> <span className="font-medium text-foreground">{req.branch?.name ?? "—"}</span></div>
          {isOvertime ? (
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-border/70 bg-muted/30 p-3 text-center">
              <div><p className="text-xs text-muted-foreground">{t("otShiftEnd")}</p><p className="text-base font-bold text-foreground" dir="ltr">{timeOf(overtime.shiftEnd)}</p></div>
              <div><p className="text-xs text-muted-foreground">{t("otClockOut")}</p><p className="text-base font-bold text-foreground" dir="ltr">{timeOf(overtime.clockOut)}</p></div>
              <div><p className="text-xs text-muted-foreground">{t("otProposed")}</p><p className="text-base font-bold text-[#0b5cab]">{t("otMinutes", { minutes: req.proposedMinutes ?? 0 })}</p></div>
            </div>
          ) : null}
          {isOvertime && req.status === "APPROVED" ? (
            <div><span className="text-muted-foreground">{t("otApproved")}</span> <span className="font-semibold text-foreground">{t("otMinutes", { minutes: req.approvedMinutes ?? 0 })}</span></div>
          ) : null}
          {req.reason ? <div><span className="text-muted-foreground">{t("reasonLabel")}</span> <span className="text-foreground">{req.reason}</span></div> : null}
          {clockFix?.at ? (
            <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
              <p className="text-xs text-muted-foreground">{t(clockFix.type === "CLOCK_IN" ? "fixClockIn" : "fixClockOut")}</p>
              <p className="text-base font-bold text-foreground">{new Intl.DateTimeFormat(dtLocale, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true, timeZone }).format(clockFix.at)}</p>
              {claimedMinutes !== null && claimedMinutes > 0 ? <p className="text-xs text-muted-foreground">{t("fixDuration", { hours: Math.floor(claimedMinutes / 60), minutes: claimedMinutes % 60 })}</p> : null}
            </div>
          ) : null}
          {req.status === "PENDING" && legacyLeaveBlocked && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">{t("fail_LEGACY_LEAVE_UNTYPED")} <Link href="/hr/leaves" className="font-semibold underline">{t("openLeaveManagement")}</Link></p>}
          {req.status === "PENDING" && unlinkedPunchBlocked && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">{t("fail_PUNCH_REVIEW_MISSING")}</p>}
          {isClockFix && !clockFix?.at && req.status === "PENDING" && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">{t("fail_CLOCK_FIX_INVALID")}</p>}
          {requestedLines.length > 0 ? <div><span className="text-muted-foreground">{t("requestedLabel")}</span> <span className="text-foreground">{requestedLines.join(" · ")}</span></div> : null}
          <div><span className="text-muted-foreground">{t("requestedByLabel")}</span> <span className="text-foreground">{requester?.name ?? (isOvertime && overtime.source === "AUTO" ? t("otAutoSource") : "—")}</span></div>
          <div><span className="text-muted-foreground">{t("createdLabel")}</span> <span className="text-foreground">{formatDateTime(req.createdAt, locale === "ar" ? "ar-EG" : "en-GB", timeZone)}</span></div>
          {decider && decidedAt ? (
            <div><span className="text-muted-foreground">{t("decidedBy")}</span> <span className="text-foreground">{decider.name} · {formatDateTime(decidedAt, locale === "ar" ? "ar-EG" : "en-GB", timeZone)}</span></div>
          ) : null}
          {req.managerNotes && <div><span className="text-muted-foreground">{req.status === "REJECTED" ? t("rejectReason") : t("managerNotesLabel")}</span> <span className="text-foreground">{req.managerNotes}</span></div>}
          {isOvertime ? <p className="pt-1 text-xs text-muted-foreground">{t("otNoPunchChange")}</p> : null}
        </CardContent>
      </Card>

      {twoStep ? (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("otCycle")}</CardTitle></CardHeader>
          <CardContent>
            <ol className="space-y-3">
              {([
                { key: "manager", label: t("otStepManager"), state: managerState, who: firstApprover?.name ?? (managerState === "rejected" ? decider?.name : null), at: req.firstApprovedAt ?? (managerState === "rejected" ? decidedAt : null), minutes: req.firstApprovedMinutes },
                { key: "hr", label: t("otStepHr"), state: hrState, who: hrState === "done" || hrState === "rejected" ? decider?.name : null, at: hrState === "done" || hrState === "rejected" ? decidedAt : null, minutes: hrState === "done" ? req.approvedMinutes : null },
              ] as const).map((step, index) => (
                <li key={step.key} className="flex items-start gap-3">
                  <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${step.state === "done" ? "bg-emerald-600 text-white" : step.state === "rejected" ? "bg-destructive text-white" : step.state === "current" ? "bg-amber-500 text-white" : "bg-muted text-muted-foreground"}`}>{index + 1}</span>
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-foreground">{step.label}</p>
                    <p className="text-muted-foreground">
                      {t(`otStepState_${step.state}`)}
                      {step.who ? <> · {step.who}</> : null}
                      {step.at ? <> · {formatDateTime(step.at, dtLocale, timeZone)}</> : null}
                      {step.minutes ? <> · {t("otMinutes", { minutes: step.minutes })}</> : null}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            {req.status === "APPROVED" && !req.firstApprovedById ? <p className="mt-3 text-xs text-muted-foreground">{t("otOverrideNote")}</p> : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("punchesOnDate")}</CardTitle></CardHeader>
        <CardContent>
          {punches.length === 0 ? <EmptyState title={t("noPunches")} /> : (
            <div className="space-y-1.5">
              {punches.map((p) => (
                <div key={p.id} className="ba-row flex items-center justify-between px-3 py-2 text-xs">
                   <span className="font-medium text-foreground">{displayPunchType(p.type, locale)}</span>
                  <span className="text-muted-foreground">{formatTenantTime(p.timestamp, timeZone, locale === "ar" ? "ar-EG" : "en-GB")} · {getStatusLabel(p.status, locale)} · {p.insideGeofence ? t("inLabel") : t("outLabel")}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {canDecide && req.status === "PENDING" && (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("decisionCard")}</CardTitle></CardHeader>
          <CardContent>
            <DecideForm
              worked={worked}
              requestId={req.id}
              approvalBlocked={legacyLeaveBlocked || unlinkedPunchBlocked}
              invalidClockFix={isClockFix && !clockFix?.at}
              requireRejectReason={isOvertime}
              overtime={isOvertime ? {
                maxMinutes: req.proposedMinutes ?? 0,
                defaultMinutes: req.firstApprovedMinutes ?? req.proposedMinutes ?? 0,
                sendsToHr: twoStep && req.approvalStep < 2 && overtimeDecider?.ok === true && overtimeDecider.role === "MANAGER",
                override: twoStep && req.approvalStep < 2 && overtimeDecider?.ok === true && overtimeDecider.role === "HR",
              } : undefined}
            />
          </CardContent>
        </Card>
      )}
      {isOvertime && req.status === "PENDING" && overtimeBlock ? (
        <p className="rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {overtimeBlock === "OWN_REQUEST" ? t("otCannotOwn") : overtimeBlock === "WAITING_FOR_HR" ? t("otWaitingHr") : t("otOutOfScope")}
        </p>
      ) : null}
    </div>
  );
}

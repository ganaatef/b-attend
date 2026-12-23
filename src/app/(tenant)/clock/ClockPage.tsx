"use client";

/**
 * /clock — Mobile web clock with browser geolocation.
 */
import { useSyncExternalStore, useState } from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { clockAction } from "./actions";
import type { Employee, Schedule, ShiftPolicy, Punch, Branch } from "@prisma/client";
import { Loader2, MapPin, LogIn, LogOut, AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { formatTenantTime } from "@/lib/time/tenant-time";
import { useTranslations, useLocale } from "next-intl";
import { employeeDisplayName } from "@/lib/employee-display";
import { displayPunchType } from "@/lib/locale-display";
import { PageHeader } from "@/components/app/PageHeader";
import { Clock as PageIcon } from "lucide-react";

type EmployeeWithRelations = Employee & { branch: Branch | null; defaultShiftPolicy: ShiftPolicy | null };

interface ClockPageProps {
  employee: EmployeeWithRelations | null;
  schedule: (Schedule & { shiftPolicy: ShiftPolicy | null }) | null;
  lastPunch: Punch | null;
  /** Decided on the server from the open clock-in (night shifts span midnight). */
  nextAction: "CLOCK_IN" | "CLOCK_OUT";
  /** The company's zone; times are shown in it. */
  timeZone: string;
}

function watchConnection(changed: () => void) {
  window.addEventListener("online", changed);
  window.addEventListener("offline", changed);
  return () => {
    window.removeEventListener("online", changed);
    window.removeEventListener("offline", changed);
  };
}

export function ClockPage({ employee, schedule, lastPunch, nextAction, timeZone }: ClockPageProps) {
  const t = useTranslations("clock");
  const locale = useLocale();
  const [state, formAction] = useActionState(clockAction, { ok: false } as { ok: boolean; error?: string; punchId?: string; insideGeofence?: boolean; distanceMeters?: number; status?: string; type?: string });
  const [pending, setPending] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  // Outside the work area with no approved mission: offer to request one.
  const [missionHint, setMissionHint] = useState(false);
  const online = useSyncExternalStore(watchConnection, () => navigator.onLine, () => true);

  if (!employee) {
    return (
      <Card><CardContent className="py-12">
        <p className="text-center text-sm text-muted-foreground">{t("noEmployeeDesc")}</p>
      </CardContent></Card>
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGeoError(null);
    if (!navigator.onLine) return setGeoError(t("offline"));
    setPending(true);
    let sending = false;
    try {
      if (!("geolocation" in navigator)) {
        setGeoError(t("geolocationNotSupported"));
        setPending(false);
        return;
      }
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
      });
      const formData = new FormData();
      formData.set("employeeId", employee!.id);
      formData.set("type", nextAction);
      formData.set("latitude", String(pos.coords.latitude));
      formData.set("longitude", String(pos.coords.longitude));
      formData.set("source", "MOBILE_WEB");
      sending = true;
      const result = await clockAction({}, formData);
      if (!result.ok) setGeoError(result.error ?? t("clockFailed"));
      else if ("suggestMission" in result && result.suggestMission) setMissionHint(true);
      else window.location.reload();
    } catch (err: any) {
      // The connection dropped on the way: nothing was confirmed.
      if (sending || !navigator.onLine) return setGeoError(t("offline"));
      if (err?.code === 1) setGeoError(t("locationPermissionDenied"));
      else if (err?.code === 2) setGeoError(t("locationUnavailable"));
      else if (err?.code === 3) setGeoError(t("locationTimeout"));
      else setGeoError(t("locationCaptureFailed", { message: err?.message ?? "" }));
    } finally {
      setPending(false);
    }
  }

  const branch = employee.branch;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageHeader
        title={t("title")}
        description={formatDateTime(new Date(), locale === "ar" ? "ar-EG" : "en-US", timeZone)}
        icon={PageIcon}
      />

      <Card>
        <CardContent className="pt-4">
          <div className="text-center">
            <div className="ba-tile mx-auto mb-3 h-16 w-16 rounded-2xl text-xl font-bold">
              {employeeDisplayName(employee, locale).charAt(0).toUpperCase()}
            </div>
            <h2 className="text-base font-semibold text-foreground">{employeeDisplayName(employee, locale)}</h2>
            <p className="text-xs text-muted-foreground">{employee.employeeCode} · {employee.jobTitle ?? "—"}</p>
            <p className="text-xs text-muted-foreground">{branch?.name ?? t("noBranchAssigned")}</p>
          </div>

          {schedule ? (
            <div className="mt-4 rounded-md border border-border bg-card/50 p-3 text-xs">
              <p className="font-medium text-foreground">{t("todayShift", { shift: schedule.shiftPolicy?.name ?? "—" })}</p>
              <p className="text-muted-foreground">
                {schedule.expectedStart ? formatTenantTime(schedule.expectedStart, timeZone) : "—"} → {schedule.expectedEnd ? formatTenantTime(schedule.expectedEnd, timeZone) : "—"}
              </p>
            </div>
          ) : (
            <div className="mt-4 rounded-md border border-amber-300 bg-amber-50/40 p-3 text-xs text-amber-800">
              {t("noScheduleWarning")}
            </div>
          )}

          {lastPunch && (
            <div className="mt-3 text-xs text-muted-foreground">
              {t("lastAction")}: <span className="font-medium text-foreground">{displayPunchType(lastPunch.type, locale)}</span> {locale === "ar" ? "الساعة" : "at"} {formatTenantTime(lastPunch.timestamp, timeZone)}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4">
          {!online && <p role="alert" className="mb-3 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm font-medium text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">{t("offline")}</p>}
          <form onSubmit={handleSubmit} className="space-y-3">
            <input type="hidden" name="employeeId" value={employee.id} />
            <input type="hidden" name="type" value={nextAction} />
            <Button type="submit" size="lg" className="ba-btn-glow w-full rounded-xl shadow-[0_10px_30px_-10px_rgba(30,136,229,0.8)]" disabled={pending || !online}>
              {pending ? <><Loader2 className="me-2 h-4 w-4 animate-spin" /> {t("capturingLocation")}</> :
                nextAction === "CLOCK_IN" ? <><LogIn className="me-2 h-4 w-4" /> {t("clockIn")}</> : <><LogOut className="me-2 h-4 w-4" /> {t("clockOut")}</>}
            </Button>
          </form>
          {geoError && (
            <div className="mt-3 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{geoError}</span>
            </div>
          )}
          {missionHint && (
            <div className="mt-3 rounded-md border border-amber-300/70 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
              <p className="font-medium">{t("outsideWorkAreaTitle")}</p>
              <p className="mt-1">{t("outsideWorkAreaBody")}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <a href="/missions" className="ba-action">{t("requestMission")}</a>
                <button type="button" onClick={() => window.location.reload()} className="rounded-md border border-border bg-card px-3 py-1.5 text-foreground hover:bg-muted">{t("continue")}</button>
              </div>
            </div>
          )}
          {state.ok && (
            <div className="mt-3 flex items-start gap-2 rounded-md border border-brand-success/30 bg-brand-success/5 p-2 text-xs text-brand-success">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {state.type === "CLOCK_IN" ? t("clockInSuccess") : t("clockOutSuccess")} successfully.
                {!state.insideGeofence && ` ${t("outsideGeofenceWarning")}`}
                {state.distanceMeters !== undefined && ` ${t("distanceFromBranch", { distance: String(state.distanceMeters) })}`}
              </span>
            </div>
          )}
          <div className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="h-3 w-3" /> {t("locationCapturedOnly")}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

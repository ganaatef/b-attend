"use client";

/**
 * /kiosk — Kiosk mode for shared tablets.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { ServerError } from "@/components/forms/ServerError";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clockAction, kioskLookupAction } from "../clock/actions";
import type { Branch } from "@prisma/client";
import { Loader2, LogIn, LogOut, Search, RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { employeeDisplayName } from "@/lib/employee-display";
import { formatTenantTime } from "@/lib/time/tenant-time";
import { PageHeader } from "@/components/app/PageHeader";
import { TabletSmartphone } from "lucide-react";

interface KioskProps {
  branches: Branch[];
  deviceIdentifier?: string;
  /** Branch the registered device belongs to, preselected. */
  deviceBranchId?: string;
  canManageDevices?: boolean;
}

const DEVICE_STORAGE_KEY = "battend_kiosk_device";
const DEVICE_SECRET_STORAGE_KEY = "battend_kiosk_device_secret";

function getDeviceIdentifier(prop?: string): string {
  if (prop) {
    try {
      window.localStorage.setItem(DEVICE_STORAGE_KEY, prop);
    } catch {
      /* ignore storage errors */
    }
    return prop;
  }
  try {
    return window.localStorage.getItem(DEVICE_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function getDeviceSecret(): string {
  try {
    // A setup link from "Attendance devices" carries the secret in #s=…
    const match = window.location.hash.match(/(?:^#|&)s=([^&]+)/);
    if (match) {
      const secret = decodeURIComponent(match[1]);
      setDeviceSecret(secret);
      return secret;
    }
    return window.localStorage.getItem(DEVICE_SECRET_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function setDeviceSecret(secret: string): void {
  try {
    window.localStorage.setItem(DEVICE_SECRET_STORAGE_KEY, secret);
  } catch {
    /* ignore storage errors */
  }
}

export function KioskPage({ branches, deviceIdentifier: deviceProp, deviceBranchId, canManageDevices }: KioskProps) {
  const locale = useLocale();
  const t = useTranslations("kiosk");
  const tDevices = useTranslations("kioskDevices");
  const [branchId, setBranchId] = useState(deviceBranchId ?? branches[0]?.id ?? "");
  const [lookup, setLookup] = useState<{ ok: boolean; error?: string; employee?: any; schedule?: any; lastPunch?: any; nextAction?: string; timeZone?: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [clockResult, setClockResult] = useState<{ ok: boolean; error?: string; insideGeofence?: boolean; distanceMeters?: number; type?: string } | null>(null);
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [deviceIdentifier] = useState(() => getDeviceIdentifier(deviceProp));
  const [deviceSecret, setDeviceSecretState] = useState(() => getDeviceSecret());

  // The setup link's secret (#s=…) was saved by getDeviceSecret; drop it from the address bar.
  useEffect(() => {
    if (/(?:^#|&)s=/.test(window.location.hash)) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  function handleDeviceSecretChange(v: string) {
    setDeviceSecretState(v);
    setDeviceSecret(v);
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setClockResult(null);
    const fd = new FormData();
    fd.set("branchId", branchId);
    fd.set("code", code);
    fd.set("pin", pin);
    fd.set("deviceIdentifier", deviceIdentifier);
    fd.set("deviceSecret", deviceSecret);
    const r = await kioskLookupAction({}, fd);
    setLookup(r);
    setPending(false);
  }

  async function handleClock(type: "CLOCK_IN" | "CLOCK_OUT") {
    if (!lookup?.employee) return;
    setPending(true);
    setClockResult(null);
    const fd = new FormData();
    fd.set("employeeId", lookup.employee.id);
    fd.set("type", type);
    fd.set("latitude", "0");
    fd.set("longitude", "0");
    fd.set("source", "KIOSK");
    fd.set("deviceIdentifier", deviceIdentifier);
    fd.set("deviceSecret", deviceSecret);
    const r = await clockAction({}, fd);
    setClockResult(r);
    setPending(false);
    if (r.ok) {
      setTimeout(() => {
        setLookup(null);
        setCode("");
        setPin("");
        setClockResult(null);
      }, 2500);
    }
  }

  function reset() {
    setLookup(null);
    setCode("");
    setPin("");
    setClockResult(null);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title={t("kioskMode")}
        description={t("description")}
        icon={TabletSmartphone}
        actions={canManageDevices ? <Link href="/kiosk/devices" className="ba-action">{tDevices("manageDevices")}</Link> : undefined}
      />

      <Card>
        <CardContent className="pt-6">
          <div className="mb-4">
            <Label htmlFor="branchId" className="text-sm font-medium">{t("branchLabel")}</Label>
            <Select value={branchId} onValueChange={(v) => { setBranchId(v); reset(); }}>
              <SelectTrigger id="branchId" className="mt-1 h-12 text-base"><SelectValue placeholder={t("selectBranch")} /></SelectTrigger>
              <SelectContent>{branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          {!lookup?.ok ? (
            <form onSubmit={handleLookup} className="space-y-3">
              <div>
                <Label htmlFor="deviceSecret" className="text-sm font-medium">{t("deviceSecretLabel")}</Label>
                <Input id="deviceSecret" type="password" value={deviceSecret} onChange={(e) => handleDeviceSecretChange(e.target.value)} className="mt-1 h-12 text-center tracking-widest" placeholder={t("deviceSecretPlaceholder")} autoComplete="off" />
              </div>
              <div>
                <Label htmlFor="code" className="text-sm font-medium">{t("employeeCode")}</Label>
                <Input id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="mt-1 h-14 text-center text-2xl tracking-widest" placeholder={t("codePlaceholder")} autoFocus />
              </div>
              <div>
                <Label htmlFor="pin" className="text-sm font-medium">{t("pinLabel")}</Label>
                <Input id="pin" type="password" value={pin} onChange={(e) => setPin(e.target.value)} className="mt-1 h-14 text-center text-2xl tracking-widest" placeholder={t("pinPlaceholder")} />
              </div>
              {!deviceIdentifier && <p className="text-sm text-destructive text-center">{t("deviceMissing")}</p>}
              {!deviceSecret && <p className="text-sm text-destructive text-center">{t("deviceSecretMissing")}</p>}
              {lookup?.error && <p className="text-sm text-destructive text-center"><ServerError message={lookup.error} /></p>}
              <Button type="submit" size="lg" className="w-full h-14 text-base" disabled={pending || !branchId || !code || !pin || !deviceIdentifier || !deviceSecret}>
                {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : <><Search className="me-2 h-5 w-5" /> {t("findEmployee")}</>}
              </Button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg border border-border bg-card/50 p-4 text-center">
                <div className="ba-tile mx-auto mb-2 h-16 w-16 rounded-2xl text-2xl font-bold">
                  {employeeDisplayName(lookup.employee, locale).charAt(0).toUpperCase()}
                </div>
                <p className="text-lg font-semibold text-foreground">{employeeDisplayName(lookup.employee, locale)}</p>
                <p className="text-sm text-muted-foreground">{lookup.employee.employeeCode} · {lookup.employee.jobTitle ?? "—"}</p>
                <p className="text-xs text-muted-foreground">{lookup.employee.branchName ?? "—"}</p>
                {lookup.schedule && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("shiftLabel")} {lookup.schedule.policyName} · {lookup.schedule.expectedStart ? formatTenantTime(lookup.schedule.expectedStart, lookup.timeZone ?? "") : "—"} → {lookup.schedule.expectedEnd ? formatTenantTime(lookup.schedule.expectedEnd, lookup.timeZone ?? "") : "—"}
                  </p>
                )}
              </div>

              {clockResult?.ok ? (
                <div className="rounded-lg border border-brand-success/30 bg-brand-success/5 p-4 text-center">
                  <p className="text-lg font-semibold text-brand-success">{clockResult.type === "CLOCK_IN" ? t("clockedIn") : t("clockedOut")}</p>
                  <p className="text-sm text-muted-foreground">{formatTenantTime(new Date(), lookup.timeZone ?? "")}</p>
                </div>
              ) : (
                <Button
                  size="lg"
                  className="w-full h-16 text-lg"
                  disabled={pending}
                  onClick={() => handleClock(lookup.nextAction as "CLOCK_IN" | "CLOCK_OUT")}
                >
                  {pending ? <Loader2 className="h-6 w-6 animate-spin" /> :
                    lookup.nextAction === "CLOCK_IN" ? <><LogIn className="me-2 h-6 w-6" /> {t("clockInBtn")}</> : <><LogOut className="me-2 h-6 w-6" /> {t("clockOutBtn")}</>}
                </Button>
              )}

              {clockResult?.error && <p className="text-sm text-destructive text-center"><ServerError message={clockResult.error} /></p>}

              <Button variant="ghost" size="sm" onClick={reset} className="w-full">
                <RotateCcw className="me-1.5 h-3.5 w-3.5" /> {t("cancel")}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

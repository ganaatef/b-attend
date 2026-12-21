"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Copy, Link2, Plus, Power, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { TabletSmartphone } from "lucide-react";
import {
  newKioskSetupLinkAction,
  registerKioskDeviceAction,
  removeKioskDeviceAction,
  setKioskDeviceEnabledAction,
  type DeviceSetup,
} from "./actions";

type Device = { id: string; name: string; branchName: string; enabled: boolean; lastSeen: string | null };

/** Shows the one-time setup link for a tablet. The secret is in the #fragment, so it never reaches server logs. */
function SetupLink({ setup, onClose }: { setup: DeviceSetup; onClose: () => void }) {
  const t = useTranslations("kioskDevices");
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/kiosk?device=${encodeURIComponent(setup.deviceIdentifier)}#s=${encodeURIComponent(setup.deviceSecret)}`;
  return (
    <Card className="border-amber-300 bg-amber-50/60 p-4">
      <p className="text-sm font-semibold text-foreground">{t("setupTitle", { name: setup.name })}</p>
      <ol className="mt-2 list-decimal space-y-1 ps-5 text-sm text-foreground">
        <li>{t("setupStep1")}</li>
        <li>{t("setupStep2")}</li>
        <li>{t("setupStep3")}</li>
      </ol>
      <div className="mt-3 flex items-center gap-2">
        <Input readOnly value={link} dir="ltr" className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={async () => {
            try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* select and copy by hand */ }
          }}
        >
          <Copy className="h-3.5 w-3.5" /> {copied ? t("copied") : t("copy")}
        </Button>
      </div>
      <p className="mt-2 text-xs font-medium text-amber-800">{t("setupOnce")}</p>
      <Button type="button" size="sm" variant="ghost" className="mt-2" onClick={onClose}>{t("done")}</Button>
    </Card>
  );
}

export function DevicesClient({ branches, devices }: { branches: { id: string; name: string }[]; devices: Device[] }) {
  const t = useTranslations("kioskDevices");
  const router = useRouter();
  const [state, register, registering] = useActionState(registerKioskDeviceAction, null);
  const [setup, setSetup] = useState<DeviceSetup | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const shown = setup ?? (state?.ok ? state.setup ?? null : null);
  const [dismissed, setDismissed] = useState<string | null>(null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string; setup?: DeviceSetup }>) =>
    start(async () => {
      setError(null);
      const result = await fn();
      if (!result.ok) setError(t(`error_${result.error ?? "FAILED"}`));
      else if (result.setup) { setSetup(result.setup); setDismissed(null); }
      router.refresh();
    });

  return (
    <div className="space-y-4">
      {shown && dismissed !== shown.deviceSecret && <SetupLink setup={shown} onClose={() => { setDismissed(shown.deviceSecret); setSetup(null); }} />}

      <Card className="border-border p-4">
        <p className="text-sm font-semibold text-foreground">{t("registerTitle")}</p>
        <form action={register} className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="branchId">{t("branch")}</Label>
            <select id="branchId" name="branchId" required className="flex h-9 w-full rounded-lg border border-input bg-card px-3 text-sm">
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="name">{t("deviceName")}</Label>
            <Input id="name" name="name" required minLength={2} maxLength={60} placeholder={t("deviceNamePlaceholder")} />
          </div>
          <Button type="submit" disabled={registering || branches.length === 0}><Plus className="h-3.5 w-3.5" /> {t("register")}</Button>
        </form>
        {state && !state.ok && <p className="mt-2 text-xs text-destructive">{t(`error_${state.error}`)}</p>}
      </Card>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Card className="border-border p-4">
        {devices.length === 0 ? (
          <EmptyState icon={TabletSmartphone} title={t("empty")} />
        ) : (
          <div className="divide-y divide-border/60">
            {devices.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium text-foreground">{d.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {d.branchName} · {d.lastSeen ? t("lastSeen", { when: d.lastSeen }) : t("neverUsed")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${d.enabled ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-border bg-muted text-muted-foreground"}`}>
                    {d.enabled ? t("on") : t("off")}
                  </span>
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setKioskDeviceEnabledAction(d.id, !d.enabled))}>
                    <Power className="h-3.5 w-3.5" /> {d.enabled ? t("turnOff") : t("turnOn")}
                  </Button>
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => { if (confirm(t("newLinkConfirm"))) run(() => newKioskSetupLinkAction(d.id)); }}>
                    <Link2 className="h-3.5 w-3.5" /> {t("newLink")}
                  </Button>
                  <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => { if (confirm(t("removeConfirm", { name: d.name }))) run(() => removeKioskDeviceAction(d.id)); }}>
                    <Trash2 className="h-3.5 w-3.5" /> {t("remove")}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

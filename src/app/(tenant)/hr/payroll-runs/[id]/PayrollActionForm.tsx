"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

type Result = { ok: boolean; error?: string };

export function PayrollActionForm({ action, children }: { action: () => Promise<Result>; children: React.ReactNode }) {
  const t = useTranslations("hrPayrollRuns");
  const router = useRouter();
  const [state, submit, pending] = useActionState(async (): Promise<string | null> => {
    try {
      const result = await action();
      if (result.ok) { router.refresh(); return null; }
      const error = result.error ?? "";
      const profiles = /^(\d+) employee\(s\) have no payroll profile$/.exec(error);
      if (profiles) return t("actionProfilesMissing", { count: Number(profiles[1]) });
      if (error === "Permission denied") return t("actionDenied");
      if (error.startsWith("Payroll is being reviewed")) return t("actionBusy");
      if (error.startsWith("Attendance changed")) return t("actionRecalculate");
      if (error.startsWith("Set the missing clock-outs")) return t("actionMissingOut");
      if (error.startsWith("Decide the pending adjustments")) return t("actionPendingAdjustments");
      if (error.startsWith("Cannot lock payroll run")) return t("actionLockBlocked");
      if (error.startsWith("Approved payroll runs cannot change")) return t("actionReopenFirst");
      if (error.startsWith("Generate payroll lines")) return t("actionGenerateFirst");
      if (error.startsWith("Lines already exist")) return t("actionLinesExist");
      if (/^(Only |Lines can only|Payroll run not found|Cannot cancel|Run already cancelled)/.test(error)) return t("actionStateChanged");
      return t("actionError");
    } catch {
      return t("actionError");
    }
  }, null);
  return <form action={submit} className="max-w-full">
    <fieldset disabled={pending} className="contents">{children}</fieldset>
    {pending && <p role="status" className="mt-1 text-xs text-muted-foreground">{t("actionWorking")}</p>}
    {state && <p role="alert" className="mt-1 text-sm text-destructive">{state} <button type="button" onClick={() => router.refresh()} className="underline">{t("refreshStatus")}</button></p>}
  </form>;
}

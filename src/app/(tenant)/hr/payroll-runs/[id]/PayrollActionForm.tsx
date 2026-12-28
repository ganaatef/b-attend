"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

type Result = { ok: boolean; error?: string };

export function PayrollActionForm({ action, children, className }: { action: (formData: FormData) => Promise<Result>; children: React.ReactNode; className?: string }) {
  const t = useTranslations("hrPayrollRuns");
  const router = useRouter();
  const [state, submit, pending] = useActionState(async (_previous: string | null, values: FormData): Promise<string | null> => {
    try {
      const result = await action(values);
      if (result.ok) { router.refresh(); return null; }
      const error = result.error ?? "";
      const profiles = /^(\d+) employee\(s\) have no payroll profile$/.exec(error);
      if (profiles) return t("actionProfilesMissing", { count: Number(profiles[1]) });
      if (error === "Permission denied") return t("actionDenied");
      if (error.startsWith("Payroll is being reviewed")) return t("actionBusy");
      if (error.startsWith("An advance due in this month")) return t("actionAdvanceLaterRun");
      if (error.startsWith("Payroll amounts changed")) return t("actionAmountsChanged");
      if (error.startsWith("Payroll employee eligibility")) return t("actionRosterChanged");
      if (error.startsWith("Payroll adjustments or claimed advances changed")) return t("actionFinancialChanged");
      if (error.startsWith("This employee has no payroll line")) return t("actionAdjustmentLineMissing");
      if (error.startsWith("The payroll line could not be recalculated")) return t("actionAdjustmentRecalcFailed");
      if (error.startsWith("Adjustment not found") || error.startsWith("Request is no longer pending")) return t("actionStateChanged");
      if (error.startsWith("Employee not found")) return t("actionAdjustmentEmployee");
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
    <fieldset disabled={pending} className={className ?? "contents"}>{children}</fieldset>
    {pending && <p role="status" className="mt-1 text-xs text-muted-foreground">{t("actionWorking")}</p>}
    {state && <p role="alert" className="mt-1 text-sm text-destructive">{state} <button type="button" onClick={() => router.refresh()} className="underline">{t("refreshStatus")}</button></p>}
  </form>;
}

"use client";

/** Approves a leave request; when they clocked in on some of its days, says so and asks first. */
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ServerError } from "@/components/forms/ServerError";
import { approveLeaveRequestAction } from "@/app/(tenant)/hr/actions";

export function ApproveLeaveButton({ id, worked, className }: { id: string; worked: string | null; className?: string }) {
  const t = useTranslations("approvals");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = () => start(async () => {
    const result = await approveLeaveRequestAction(id, asking);
    setError(result.ok ? null : ("error" in result && result.error) || null);
    setAsking(false);
  });
  const button = className ?? "rounded-md bg-brand-success px-2 py-1 text-xs font-medium text-white hover:bg-brand-success/90";
  return (
    <div className="space-y-1.5">
      {asking ? (
        <div role="alert" className="max-w-xs space-y-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          <p>{t("workedDays", { days: worked ?? "" })} {t("workedBody")}</p>
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={send} className={button}>{t("workedConfirm")}</button>
            <button type="button" onClick={() => setAsking(false)} className="rounded-md border border-amber-900/30 px-2 py-1 font-medium">{t("back")}</button>
          </div>
        </div>
      ) : <button type="button" disabled={pending} onClick={() => (worked ? setAsking(true) : send())} className={button}>{t("approve")}</button>}
      {error && <p role="alert" className="text-xs text-destructive"><ServerError message={error} /></p>}
    </div>
  );
}

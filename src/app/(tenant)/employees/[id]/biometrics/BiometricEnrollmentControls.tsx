"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  requestEmployeeBiometricEnrollmentAction,
  revokeEmployeeBiometricEnrollmentAction,
} from "../../biometric-actions";

type Props = {
  employeeId: string;
  status: "NONE" | "PENDING" | "ACTIVE" | "REVOKED" | "REENROLL_REQUIRED";
  hasActiveUser: boolean;
  providerAvailable: boolean;
};

type Feedback = "requestSuccess" | "revokeSuccess" | "requestError" | "revokeError" | "permissionError" | "accountOff";

export function BiometricEnrollmentControls({ employeeId, status, hasActiveUser, providerAvailable }: Props) {
  const t = useTranslations("employeeFaceVerification");
  const [pending, startTransition] = useTransition();
  const [working, setWorking] = useState<"request" | "revoke">("request");
  const [message, setMessage] = useState<Feedback | null>(null);
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const blockersId = useId();
  const blocked = !hasActiveUser || !providerAvailable;
  const canRevoke = status === "PENDING" || status === "ACTIVE";

  const run = (kind: "request" | "revoke") => {
    const form = new FormData();
    form.set("employeeId", employeeId);
    if (kind === "revoke") form.set("reason", reason);
    setWorking(kind);
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await (kind === "request"
          ? requestEmployeeBiometricEnrollmentAction(form)
          : revokeEmployeeBiometricEnrollmentAction(form));
        if (result.ok) {
          setMessage(kind === "request" ? "requestSuccess" : "revokeSuccess");
          setReason("");
        } else if (result.error === "FORBIDDEN" || result.error === "PERMISSION_DENIED:biometrics.manage") {
          setMessage("permissionError");
        } else if (result.error === "ACTIVE_USER_REQUIRED") {
          setMessage("accountOff");
        } else {
          setMessage(kind === "request" ? "requestError" : "revokeError");
        }
      } catch {
        setMessage(kind === "request" ? "requestError" : "revokeError");
      }
    });
  };

  return (
    <div className="space-y-3">
      {blocked && status !== "ACTIVE" && (
        <div id={blockersId} className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-950">
          <p className="font-semibold">{t("unavailableTitle")}</p>
          <ul className="list-disc space-y-1 ps-5">
            {!providerAvailable && <li>{t("providerOff")}</li>}
            {!hasActiveUser && <li>{t("accountOff")}</li>}
          </ul>
        </div>
      )}

      {status === "PENDING" && <p className="text-sm text-muted-foreground">{t("waiting")}</p>}
      {status !== "ACTIVE" && (
        <Button
          type="button"
          variant={status === "PENDING" ? "outline" : "default"}
          disabled={pending || blocked}
          aria-describedby={blocked ? blockersId : undefined}
          className="min-h-10 w-full sm:w-auto"
          onClick={() => run("request")}
        >
          {pending && working === "request" ? t("requesting") : t(status === "NONE" ? "request" : status === "PENDING" ? "restart" : "requestAgain")}
        </Button>
      )}

      {canRevoke && (
        <div className="space-y-2 border-t pt-3">
          <label htmlFor={reasonId} className="block text-sm font-medium">{t("reason")}</label>
          <Input id={reasonId} aria-describedby={`${reasonId}-help`} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} className="max-w-sm" />
          <p id={`${reasonId}-help`} className="text-xs text-muted-foreground">{t("reasonHelp")}</p>
          <Button type="button" variant="destructive" className="min-h-10 w-full sm:w-auto" disabled={pending || reason.trim().length < 3} onClick={() => run("revoke")}>
            {pending && working === "revoke" ? t("revoking") : t(status === "PENDING" ? "cancel" : "revoke")}
          </Button>
        </div>
      )}
      {message && <p className="text-sm text-muted-foreground" role="status">{t(message)}</p>}
    </div>
  );
}

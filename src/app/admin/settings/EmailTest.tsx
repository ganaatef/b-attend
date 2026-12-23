"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sendTestEmailAction } from "@/app/admin/actions";

/** Says whether emails can be sent, and sends one to check. */
export function EmailTest({ ready }: { ready: boolean }) {
  const t = useTranslations("adminSettings");
  const [state, action, pending] = useActionState<{ ok?: boolean; error?: string }, FormData>(sendTestEmailAction, {});
  if (!ready) return <p className="text-sm text-destructive">{t("emailOff")}</p>;
  return (
    <form action={action} className="space-y-2">
      <Label htmlFor="testEmailTo">{t("emailTestTo")}</Label>
      <div className="flex gap-2">
        <Input id="testEmailTo" name="to" type="email" dir="ltr" required className="max-w-sm" />
        <Button type="submit" size="sm" disabled={pending}>{t("emailTestSend")}</Button>
      </div>
      {state.ok ? <p role="status" className="text-sm text-brand-success">{t("emailTestSent")}</p> : null}
      {state.error ? <p role="alert" className="text-sm text-destructive">{t("emailTestFailed")} <bdi dir="ltr">{state.error}</bdi></p> : null}
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { deactivatePayrollProfileAction } from "../../actions";
import { ServerError } from "@/components/forms/ServerError";

export function DeactivatePayrollProfileForm({ profileId }: { profileId: string }) {
  const t = useTranslations("hrPayrollProfiles");
  const router = useRouter();
  const [error, action, pending] = useActionState(async (_previous: string | null, _form: FormData): Promise<string | null> => {
    try {
      const result = await deactivatePayrollProfileAction(profileId);
      if (result.ok) { router.refresh(); return null; }
      return result.error ?? "An unexpected error occurred. Please try again.";
    } catch { return "An unexpected error occurred. Please try again."; }
  }, null);
  return <form action={action} className="max-w-full">
    <button type="submit" disabled={pending} className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/5 disabled:opacity-50">
      {pending ? t("saving") : t("deactivateBtn")}
    </button>
    {error && <p role="alert" className="mt-1 text-xs text-destructive"><ServerError message={error} /></p>}
  </form>;
}

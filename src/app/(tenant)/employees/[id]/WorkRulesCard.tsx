"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WorkPatternFields } from "@/components/employees/WorkPatternFields";
import { updateEmployeeWorkRulesAction, type WorkRulesFormState } from "../../actions";

/** The work rules card on the employee profile (daily hours, days off). */
export function WorkRulesCard({
  employeeId,
  dailyWorkMinutes,
  weeklyDaysOff,
  policyDaysLabel,
}: {
  employeeId: string;
  dailyWorkMinutes: number | null;
  weeklyDaysOff: string | null;
  policyDaysLabel?: string;
}) {
  const t = useTranslations("workRules");
  const [state, formAction, pending] = useActionState<WorkRulesFormState, FormData>(
    updateEmployeeWorkRulesAction.bind(null, employeeId),
    { ok: false },
  );

  return (
    <form action={formAction} className="space-y-4">
      <WorkPatternFields idPrefix={`employee-${employeeId}-pattern`} dailyWorkMinutes={dailyWorkMinutes} weeklyDaysOff={weeklyDaysOff} policyDaysLabel={policyDaysLabel} />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> {t("saving")}</> : t("saveWorkRules")}
        </Button>
        {state.ok && <p role="status" className="text-xs font-medium text-brand-success">{t("savedWorkRules")}</p>}
        {!state.ok && state.errorCode && (
          <p className="text-xs text-destructive">
            {state.errorCode === "INVALID_DAILY_HOURS" ? t("invalidDailyHours") : state.errorCode === "FORBIDDEN" ? t("forbidden") : t("genericError")}
          </p>
        )}
        {!state.ok && !state.errorCode && state.error && <p className="text-xs text-destructive">{t("genericError")}</p>}
      </div>
    </form>
  );
}

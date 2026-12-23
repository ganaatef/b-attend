"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { WorkPatternFields } from "@/components/employees/WorkPatternFields";
import { updateEmployeeWorkRulesAction, type WorkRulesFormState } from "../../actions";

/** The work rules card on the employee profile (daily hours, days off). */
export function WorkRulesCard({
  employeeId,
  dailyWorkMinutes,
  weeklyDaysOff,
  policyDaysLabel,
  canClockAtAnyBranch,
  canEditAnyBranch,
  attendanceExempt,
  isManagerByRole,
}: {
  employeeId: string;
  dailyWorkMinutes: number | null;
  weeklyDaysOff: string | null;
  policyDaysLabel?: string;
  canClockAtAnyBranch: boolean;
  /** The viewer manages attendance for this employee (may change the any-branch flag). */
  canEditAnyBranch: boolean;
  attendanceExempt: boolean;
  /** The employee's login is a manager role, who clocks at any branch anyway. */
  isManagerByRole: boolean;
}) {
  const t = useTranslations("workRules");
  const [state, formAction, pending] = useActionState<WorkRulesFormState, FormData>(
    updateEmployeeWorkRulesAction.bind(null, employeeId),
    { ok: false },
  );

  return (
    <form action={formAction} className="space-y-4">
      <WorkPatternFields idPrefix={`employee-${employeeId}-pattern`} dailyWorkMinutes={dailyWorkMinutes} weeklyDaysOff={weeklyDaysOff} policyDaysLabel={policyDaysLabel} />
      {canEditAnyBranch && (
        <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
          <input type="hidden" name="anyBranchField" value="1" />
          <label htmlFor={`employee-${employeeId}-any-branch`} className="flex cursor-pointer items-start gap-2 text-sm text-foreground">
            <Checkbox id={`employee-${employeeId}-any-branch`} name="canClockAtAnyBranch" value="true" defaultChecked={canClockAtAnyBranch} className="mt-0.5" />
            <span>
              <span className="block font-medium">{t("anyBranchLabel")}</span>
              <span className="block text-xs text-muted-foreground">{isManagerByRole ? t("anyBranchManagerHint") : t("anyBranchHint")}</span>
            </span>
          </label>
          <label htmlFor={`employee-${employeeId}-exempt`} className="mt-3 flex cursor-pointer items-start gap-2 text-sm text-foreground">
            <Checkbox id={`employee-${employeeId}-exempt`} name="attendanceExempt" value="true" defaultChecked={attendanceExempt} className="mt-0.5" />
            <span>
              <span className="block font-medium">{t("exemptLabel")}</span>
              <span className="block text-xs text-muted-foreground">{t("exemptHint")}</span>
            </span>
          </label>
        </div>
      )}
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

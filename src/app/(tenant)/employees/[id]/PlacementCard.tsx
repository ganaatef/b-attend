"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { updateEmployeePlacementAction, type PlacementFormState } from "../../actions";

type Option = { id: string; name: string };

/** Move the employee to another branch, department or directorate. */
export function PlacementCard({ employeeId, branchId, departmentId, divisionId, managerId, managers, autoManager, branches, departments, divisions }: {
  employeeId: string;
  branchId: string | null;
  departmentId: string | null;
  divisionId: string | null;
  managerId: string | null;
  /** Null when this user may not choose managers. */
  managers: Option[] | null;
  /** Who the manager is while none is chosen. */
  autoManager: string | null;
  branches: Option[];
  departments: Array<Option & { divisionName: string | null }>;
  divisions: Option[];
}) {
  const t = useTranslations("employees");
  const [state, action, pending] = useActionState<PlacementFormState, FormData>(updateEmployeePlacementAction.bind(null, employeeId), null);
  const field = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="placement-branch">{t("branch")}</Label>
          <select id="placement-branch" name="branchId" defaultValue={branchId ?? ""} required className={field}>
            <option value="" disabled>—</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="placement-department">{t("department")}</Label>
          <select id="placement-department" name="departmentId" defaultValue={departmentId ?? ""} className={field}>
            <option value="">—</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}{d.divisionName ? ` (${d.divisionName})` : ""}</option>)}
          </select>
        </div>
        {divisions.length > 0 && (
          <div>
            <Label htmlFor="placement-division">{t("division")}</Label>
            <select id="placement-division" name="divisionId" defaultValue={divisionId ?? ""} className={field}>
              <option value="">—</option>
              {divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
        )}
        {managers && (
          <div>
            <Label htmlFor="placement-manager">{t("directManager")}</Label>
            <select id="placement-manager" name="managerId" defaultValue={managerId ?? ""} className={field}>
              <option value="">{autoManager ? t("directManagerAuto", { name: autoManager }) : t("directManagerNone")}</option>
              {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t("placementHint")} {managers ? t("directManagerHint") : null}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}><ArrowLeftRight className="me-1.5 h-4 w-4" />{t("placementSave")}</Button>
        {state?.ok && <span className="text-sm text-emerald-700">{t("placementSaved")}</span>}
        {state && !state.ok && <span role="alert" className="text-sm text-destructive">{t(`placementError_${state.errorCode ?? "FORBIDDEN"}`)}</span>}
      </div>
    </form>
  );
}

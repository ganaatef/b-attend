"use client";

import { useState, useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { bulkScheduleAction } from "../../actions";
import type { Branch, Employee, ShiftPolicy } from "@prisma/client";
import { Loader2 } from "lucide-react";
import { WeekdayPicker } from "@/components/forms/WeekdayPicker";
import { DEFAULT_WEEKEND_DAYS } from "@/lib/weekdays";
import { ServerError } from "@/components/forms/ServerError";

export function BulkScheduleForm({ branches, employees, policies }: { branches: Pick<Branch, "id" | "name">[]; employees: Pick<Employee, "id" | "fullName" | "employeeCode" | "branchId">[]; policies: Pick<ShiftPolicy, "id" | "name" | "startTime" | "endTime" | "weekendDays">[] }) {
  const [state, formAction] = useActionState(bulkScheduleAction, { ok: false } as { ok: boolean; error?: string; created?: number; skipped?: number; conflicts?: number; daysOffSkipped?: number; holidaysSkipped?: number });
  const { pending } = useFormStatus();
  const t = useTranslations("schedules");
  const [selectedBranch, setSelectedBranch] = useState("");
  const [weekendDays, setWeekendDays] = useState(DEFAULT_WEEKEND_DAYS);

  function handlePolicyChange(policyId: string) {
    // Start from the days off saved on the chosen shift policy.
    const policy = policies.find((p) => p.id === policyId);
    if (policy) setWeekendDays(policy.weekendDays ?? DEFAULT_WEEKEND_DAYS);
  }

  const filteredEmployees = selectedBranch
    ? employees.filter((e) => e.branchId === selectedBranch)
    : employees;

  function handleSelectAll(e: React.ChangeEvent<HTMLInputElement>) {
    document.querySelectorAll<HTMLInputElement>('input[data-employee-checkbox]').forEach((cb) => { cb.checked = e.target.checked; });
    syncHidden();
  }
  function syncHidden() {
    const checked = Array.from(document.querySelectorAll<HTMLInputElement>('input[data-employee-checkbox]:checked')).map((cb) => cb.value);
    const hidden = document.getElementById('employeeIds-hidden') as HTMLInputElement | null;
    if (hidden) hidden.value = checked.join(",");
  }

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="branchId">{t("branchRequired")}</Label>
          <Select name="branchId" required value={selectedBranch} onValueChange={(v) => { setSelectedBranch(v); syncHidden(); }}>
            <SelectTrigger id="branchId"><SelectValue placeholder={t("selectPlaceholder")} /></SelectTrigger>
            <SelectContent>{branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="shiftPolicyId">{t("shiftPolicyLabelFull")}</Label>
          <Select name="shiftPolicyId" required onValueChange={handlePolicyChange}><SelectTrigger id="shiftPolicyId"><SelectValue placeholder={t("selectPlaceholder")} /></SelectTrigger><SelectContent>{policies.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
        </div>
        <div><Label htmlFor="dateFrom">{t("dateFrom")}</Label><Input id="dateFrom" name="dateFrom" type="date" required /></div>
        <div><Label htmlFor="dateTo">{t("dateTo")}</Label><Input id="dateTo" name="dateTo" type="date" required /></div>
        <div className="sm:col-span-2"><Label>{t("weekendDaysLabel")}</Label><WeekdayPicker name="weekendDays" value={weekendDays} onChange={setWeekendDays} /></div>
      </div>
      <div>
        <div className="flex items-center justify-between">
          <Label>{t("employeeRequired")} {selectedBranch && <span className="text-xs text-muted-foreground">{t("inBranchCount", { count: filteredEmployees.length })}</span>}</Label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" onChange={handleSelectAll} /> {t("selectAll")}</label>
        </div>
        <div className="mt-2 max-h-64 overflow-y-auto rounded-md border border-border bg-card p-2 space-y-1 battend-scroll">
          {filteredEmployees.length === 0 ? <p className="text-xs text-muted-foreground">{selectedBranch ? t("noEmployeesInBranch") : t("selectBranchFirst")}</p> : filteredEmployees.map((e) => (
            <label key={e.id} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted/40">
              <input type="checkbox" data-employee-checkbox value={e.id} onChange={syncHidden} />
              <span className="text-foreground">{e.fullName}</span>
              <span className="text-xs text-muted-foreground">{e.employeeCode}</span>
            </label>
          ))}
        </div>
        <input type="hidden" id="employeeIds-hidden" name="employeeIds" value="" />
      </div>
      {state.error && <p className="text-xs text-destructive"><ServerError message={state.error} /></p>}
      {state.ok && <p className="text-xs text-brand-success">{t("createdSchedules", { count: state.created ?? 0, skipped: state.skipped ?? 0 })}{(state.conflicts ?? 0) > 0 ? ` ${t("conflictsCount", { count: state.conflicts ?? 0 })}` : ""}{(state.daysOffSkipped ?? 0) + (state.holidaysSkipped ?? 0) > 0 ? ` ${t("workRulesSkipped", { daysOff: state.daysOffSkipped ?? 0, holidays: state.holidaysSkipped ?? 0 })}` : ""}</p>}
      <Button type="submit" size="sm" disabled={pending}>{pending ? <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> {t("generating")}</> : t("generateSchedulesBtn")}</Button>
    </form>
  );
}

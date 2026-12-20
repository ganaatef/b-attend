"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { recordEmployeePunchAction, type ManagerPunchState } from "./actions";

const ERROR_KEYS: Record<string, string> = {
  SELF: "recordErrorSelf",
  FORBIDDEN: "recordErrorForbidden",
  INACTIVE: "recordErrorInactive",
  TIME_IN_FUTURE: "recordErrorFuture",
  TIME_TOO_OLD: "recordErrorTooOld",
  REASON_REQUIRED: "recordErrorReason",
  ALREADY_CLOCKED_IN: "recordErrorAlreadyIn",
  CLOCK_IN_REQUIRED: "recordErrorNoClockIn",
  LATER_PUNCH_EXISTS: "recordErrorLaterPunch",
  INVALID: "recordErrorInvalid",
};

/** Record a clock-in/out for an employee in the manager's scope, at a chosen branch. */
export function RecordPunchForm({
  employees,
  branches,
}: {
  employees: Array<{ id: string; name: string; code: string; branchId: string | null }>;
  branches: Array<{ id: string; name: string }>;
}) {
  const t = useTranslations("live");
  const [state, action, pending] = useActionState<ManagerPunchState, FormData>(recordEmployeePunchAction, { ok: false });
  const [employeeId, setEmployeeId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [backdate, setBackdate] = useState(false);

  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="record-employee">{t("recordEmployee")}</Label>
          <Select name="employeeId" value={employeeId} onValueChange={(v) => { setEmployeeId(v); if (!branchId) setBranchId(employees.find((e) => e.id === v)?.branchId ?? ""); }} required>
            <SelectTrigger id="record-employee"><SelectValue placeholder={t("recordPick")} /></SelectTrigger>
            <SelectContent>{employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.name} · {e.code}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="record-branch">{t("recordBranch")}</Label>
          <Select name="branchId" value={branchId} onValueChange={setBranchId} required>
            <SelectTrigger id="record-branch"><SelectValue placeholder={t("recordPick")} /></SelectTrigger>
            <SelectContent>{branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="record-type">{t("recordType")}</Label>
          <Select name="type" defaultValue="CLOCK_IN">
            <SelectTrigger id="record-type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="CLOCK_IN">{t("recordClockIn")}</SelectItem>
              <SelectItem value="CLOCK_OUT">{t("recordClockOut")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <input type="checkbox" checked={backdate} onChange={(e) => setBackdate(e.target.checked)} className="h-3.5 w-3.5 accent-current" />
        {t("recordEarlierTime")}
      </label>
      {backdate && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label htmlFor="record-at">{t("recordAt")}</Label>
            <Input id="record-at" name="at" type="datetime-local" required dir="ltr" />
            <p className="mt-1 text-xs text-muted-foreground">{t("recordAtHint")}</p>
          </div>
        </div>
      )}
      <div>
        <Label htmlFor="record-reason">{backdate ? t("recordReasonRequired") : t("recordReason")}</Label>
        <Textarea id="record-reason" name="reason" rows={2} maxLength={500} required={backdate} minLength={backdate ? 3 : undefined} placeholder={t("recordReasonPlaceholder")} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending || !employeeId || !branchId}>
          {pending ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : <UserCheck className="me-1.5 h-3.5 w-3.5" />}
          {t("recordSubmit")}
        </Button>
        {state.ok && <p role="status" className="text-xs font-medium text-brand-success">{state.type === "CLOCK_OUT" ? t("recordedOut") : t("recordedIn")}</p>}
        {!state.ok && (state.errorCode || state.error) && (
          <p className="text-xs text-destructive">{t((state.errorCode && ERROR_KEYS[state.errorCode]) || "recordErrorGeneric")}</p>
        )}
      </div>
    </form>
  );
}

"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createEmployeeAction, type CreateEmployeeState } from "../actions";
import type { Branch, Department, ShiftPolicy } from "@prisma/client";
import { Loader2 } from "lucide-react";

export function EmployeeForm({
  branches,
  departments,
  policies,
  nextCodes = {},
}: {
  branches: Branch[];
  departments: Department[];
  policies: ShiftPolicy[];
  /** Next code per numbered department (null = range full); see suggestEmployeeCodes. */
  nextCodes?: Record<string, string | null>;
}) {
  const t = useTranslations("employees");
  const [departmentId, setDepartmentId] = useState("");
  // null = follow the department's suggested code; a string = typed by hand.
  const [typedCode, setTypedCode] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState(async (prev: CreateEmployeeState, formData: FormData) => {
    const result = await createEmployeeAction(prev, formData);
    if (result.ok) setTypedCode(null);
    return result;
  }, { ok: false });

  const numbered = departmentId !== "" && departmentId in nextCodes;
  const suggestion = numbered ? nextCodes[departmentId] : null;
  const codeValue = typedCode ?? suggestion ?? "";

  const errorText = (() => {
    switch (state.errorCode) {
      case "CODE_REQUIRED": return t("errorCodeRequired");
      case "CODE_TAKEN": return t("errorCodeTaken");
      case "CODE_RANGE_FULL": return t("errorCodeRangeFull");
      default: return state.error;
    }
  })();

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-3">
      <div>
        <Label htmlFor="employeeCode">{t("codeRequired")}</Label>
        <Input
          id="employeeCode"
          name="employeeCode"
          dir="ltr"
          required={!numbered}
          placeholder={numbered ? t("codeAutoPlaceholder") : "EMP001"}
          value={codeValue}
          onChange={(e) => setTypedCode(e.target.value)}
        />
        <input type="hidden" name="autoCode" value={suggestion ?? ""} />
        {numbered && <p className="mt-1 text-xs text-muted-foreground">{suggestion ? t("codeAutoHint") : t("codeRangeFullHint")}</p>}
      </div>
      <div className="sm:col-span-2"><Label htmlFor="fullName">{t("fullNameRequired")}</Label><Input id="fullName" name="fullName" required placeholder="Ahmed Mansour" /></div>
      <div><Label htmlFor="phone">{t("phoneLabel")}</Label><Input id="phone" name="phone" placeholder="+20 100 123 4567" /></div>
      <div><Label htmlFor="email">{t("emailLabel")}</Label><Input id="email" name="email" type="email" placeholder="ahmed@example.com" /></div>
      <div><Label htmlFor="jobTitle">{t("jobTitleLabel")}</Label><Input id="jobTitle" name="jobTitle" placeholder={t("jobTitlePlaceholder")} /></div>
      <div>
        <Label htmlFor="branchId">{t("branchRequired")}</Label>
        <Select name="branchId" required><SelectTrigger id="branchId"><SelectValue placeholder={t("selectPlaceholder")} /></SelectTrigger><SelectContent>{branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent></Select>
      </div>
      <div>
        <Label htmlFor="departmentId">{t("departmentLabel")}</Label>
        <Select name="departmentId" value={departmentId} onValueChange={(v) => { setDepartmentId(v); if (typedCode === "") setTypedCode(null); }}><SelectTrigger id="departmentId"><SelectValue placeholder="—" /></SelectTrigger><SelectContent>{departments.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select>
      </div>
      <div>
        <Label htmlFor="employmentType">{t("employmentTypeLabel")}</Label>
        <Select name="employmentType" defaultValue="FULL_TIME"><SelectTrigger id="employmentType"><SelectValue /></SelectTrigger><SelectContent>
          <SelectItem value="FULL_TIME">{t("fullTime")}</SelectItem>
          <SelectItem value="PART_TIME">{t("partTime")}</SelectItem>
          <SelectItem value="DAILY_WORKER">{t("dailyWorker")}</SelectItem>
          <SelectItem value="TEMPORARY">{t("temporary")}</SelectItem>
          <SelectItem value="CONTRACTOR">{t("contractor")}</SelectItem>
        </SelectContent></Select>
      </div>
      <div>
        <Label htmlFor="defaultShiftPolicyId">{t("defaultShiftPolicy")}</Label>
        <Select name="defaultShiftPolicyId"><SelectTrigger id="defaultShiftPolicyId"><SelectValue placeholder="—" /></SelectTrigger><SelectContent>{policies.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
      </div>
      <div><Label htmlFor="pinCode">{t("pinLabel")}</Label><Input id="pinCode" name="pinCode" placeholder="0000" /></div>
      <div className="sm:col-span-3 flex items-center gap-3">
        {!state.ok && errorText && <p className="text-xs text-destructive">{errorText}</p>}
        {state.ok && <p className="text-xs text-brand-success">{state.employeeCode ? t("employeeAddedWithCode", { code: state.employeeCode }) : t("employeeAdded")}</p>}
        <Button type="submit" size="sm" disabled={pending} className="ml-auto">{pending ? <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> {t("saving")}</> : t("addEmployeeBtn")}</Button>
      </div>
    </form>
  );
}

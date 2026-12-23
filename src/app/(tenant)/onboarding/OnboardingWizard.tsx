"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  onboardingStep1Action,
  onboardingCreateBranchAction,
  onboardingCreateDepartmentsAction,
  onboardingCreatePolicyAction,
  bulkScheduleAction,
} from "../actions";
import { Loader2, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { WeekdayPicker } from "@/components/forms/WeekdayPicker";
import { EmployeeForm } from "../employees/EmployeeForm";
import { DEFAULT_WEEKEND_DAYS } from "@/lib/weekdays";
import type { Branch, Department, Employee, ShiftPolicy, Tenant, CompanySettings } from "@prisma/client";
import { ServerError } from "@/components/forms/ServerError";
import { LocationFields } from "@/components/branches/LocationFields";

export function OnboardingWizard({
  tenant, settings, branches, departments, policies, employees, steps,
}: {
  /** The six steps and whether each is done (same list as the dashboard). */
  steps: Array<{ key: string; label: string; done: boolean }>;
  tenant: Tenant;
  settings: CompanySettings | null;
  branches: Branch[];
  departments: Department[];
  policies: ShiftPolicy[];
  employees: Employee[];
}) {
  const t = useTranslations("onboarding");
  const [tab, setTab] = useState("profile");
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-semibold text-foreground">{t("wizardTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
          {[
            { key: "profile", label: t("tabProfile") },
            { key: "branch", label: t("tabBranch") },
            { key: "departments", label: t("tabDepartments") },
            { key: "policies", label: t("tabPolicies") },
            { key: "employees", label: t("tabEmployees") },
            { key: "schedules", label: t("tabSchedules") },
            { key: "review", label: t("tabReview") },
          ].map((tabItem) => (
            <button key={tabItem.key} onClick={() => setTab(tabItem.key)} className="ba-pill" data-active={tab === tabItem.key}>
              {tabItem.label}
            </button>
          ))}
        </div>
        <div className="pt-4">
          {tab === "profile" && <Step1Profile settings={settings} tenant={tenant} />}
          {tab === "branch" && <Step2Branch branches={branches} />}
          {tab === "departments" && <Step3Departments departments={departments} />}
          {tab === "policies" && <Step4Policies policies={policies} />}
          {tab === "employees" && <Step5Employees branches={branches} departments={departments} policies={policies} employees={employees} />}
          {tab === "schedules" && <Step6Schedules branches={branches} policies={policies} employees={employees} />}
          {tab === "review" && <Review steps={steps} />}
        </div>
      </CardContent>
    </Card>
  );
}

const TIME_ZONES = ["Africa/Cairo", "Asia/Riyadh", "Asia/Dubai", "Asia/Kuwait", "Asia/Qatar", "Asia/Bahrain", "Asia/Amman"];
const CURRENCIES = ["EGP", "SAR", "AED", "KWD", "QAR", "BHD", "JOD", "USD"];

/** Keeps a value saved earlier in the list even when it isn't one of the usual ones. */
function withCurrent(options: string[], current: string): string[] {
  return options.includes(current) ? options : [current, ...options];
}

type StepResult = { ok?: boolean; error?: string };

/**
 * One wizard form: keeps what was typed when the server refuses it, says why,
 * and clears itself after a successful add.
 */
function StepForm({ action, done, submit, className, children }: {
  action: (prev: StepResult, formData: FormData) => Promise<StepResult>;
  done: string;
  submit: string;
  className?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [state, setState] = useState<StepResult>({});
  const [pending, startTransition] = useTransition();
  const [formKey, setFormKey] = useState(0);
  return (
    <form
      key={formKey}
      noValidate
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(async () => {
          const result = await action({}, formData).catch(() => ({ ok: false, error: "An unexpected error occurred. Please try again." }));
          setState(result);
          if (result.ok) {
            setFormKey((key) => key + 1);
            router.refresh();
          }
        });
      }}
    >
      {children}
      <div className="sm:col-span-2 space-y-2">
        {state.error && <p role="alert" className="text-sm font-medium text-destructive"><ServerError message={state.error} /></p>}
        {state.ok && <p role="status" className="text-sm font-medium text-brand-success">{done}</p>}
        <Button type="submit" size="sm" disabled={pending}>{pending ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : null}{submit}</Button>
      </div>
    </form>
  );
}

function Step1Profile({ settings, tenant }: { settings: CompanySettings | null; tenant: Tenant }) {
  const t = useTranslations("onboarding");
  const businessTypes = useTranslations("businessTypes");
  const timezone = settings?.timezone ?? "Africa/Cairo";
  const currency = settings?.currency ?? "EGP";
  const industry = settings?.industry || (tenant.businessType && businessTypes.has(tenant.businessType) ? businessTypes(tenant.businessType) : "");
  const [state, setState] = useState<{ ok?: boolean; error?: string }>({});
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function onSubmit(fd: FormData) {
    setPending(true);
    const r = await onboardingStep1Action({}, fd);
    setState(r);
    setPending(false);
    router.refresh();
  }

  return (
    <form action={onSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>{t("companyNameLabel")}</Label>
          <Input value={tenant.name} disabled />
        </div>
        <div>
          <Label htmlFor="industry">{t("industryLabel")}</Label>
          <Input id="industry" name="industry" defaultValue={industry} placeholder={t("industryPlaceholder")} />
        </div>
        <div>
          <Label htmlFor="timezone">{t("timezoneLabel")}</Label>
          <Select name="timezone" defaultValue={timezone}>
            <SelectTrigger id="timezone" dir="ltr"><SelectValue /></SelectTrigger>
            <SelectContent>
              {withCurrent(TIME_ZONES, timezone).map((zone) => <SelectItem key={zone} value={zone}>{zone}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="currency">{t("currencyLabel")}</Label>
          <Select name="currency" defaultValue={currency}>
            <SelectTrigger id="currency" dir="ltr"><SelectValue /></SelectTrigger>
            <SelectContent>
              {withCurrent(CURRENCIES, currency).map((code) => <SelectItem key={code} value={code}>{code}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="defaultLanguage">{t("defaultLanguageLabel")}</Label>
          <Select name="defaultLanguage" defaultValue={settings?.defaultLanguage ?? "ar"}>
            <SelectTrigger id="defaultLanguage"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ar">{t("languageArabic")}</SelectItem>
              <SelectItem value="en">{t("languageEnglish")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      {state.error && <p className="text-xs text-destructive"><ServerError message={state.error} /></p>}
      {state.ok && <p className="text-xs text-brand-success">{t("profileSaved")}</p>}
      <Button type="submit" size="sm" disabled={pending}>{pending ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : null} {t("saveProfile")}</Button>
    </form>
  );
}

function Step2Branch({ branches }: { branches: Branch[] }) {
  const t = useTranslations("onboarding");
  return (
    <div className="space-y-3">
      {branches.length > 0 && (
        <div className="space-y-1.5">
          {branches.map((b) => (
            <div key={b.id} className="ba-row flex items-center justify-between px-3 py-2 text-sm">
              <span className="font-medium text-foreground">{b.name}</span>
              <span className="text-xs text-muted-foreground">{b.code} · {b.city ?? "—"}</span>
            </div>
          ))}
        </div>
      )}
      <StepForm action={onboardingCreateBranchAction} done={t("branchSaved")} submit={t("addBranch")} className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor="name">{t("branchNameLabel")}</Label><Input id="name" name="name" required placeholder={t("branchNamePlaceholder")} /></div>
        <div><Label htmlFor="code">{t("codeLabel")}</Label><Input id="code" name="code" required placeholder={t("codePlaceholder")} /></div>
        <div><Label htmlFor="address">{t("addressLabel")}</Label><Input id="address" name="address" placeholder={t("addressPlaceholder")} /></div>
        <div><Label htmlFor="city">{t("cityLabel")}</Label><Input id="city" name="city" placeholder={t("cityPlaceholder")} /></div>
        <LocationFields />
      </StepForm>
    </div>
  );
}

function Step3Departments({ departments }: { departments: Department[] }) {
  const t = useTranslations("onboarding");
  return (
    <div className="space-y-3">
      {departments.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {departments.map((d) => (
            <span key={d.id} className="rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground">{d.name}</span>
          ))}
        </div>
      )}
      <StepForm action={onboardingCreateDepartmentsAction} done={t("departmentsSaved")} submit={t("createDepartments")} className="space-y-3">
        <div>
          <Label htmlFor="names">{t("departmentsLabel")}</Label>
          <Input id="names" name="names" placeholder={t("departmentsPlaceholder")} />
        </div>
      </StepForm>
    </div>
  );
}

function Step4Policies({ policies }: { policies: ShiftPolicy[] }) {
  const t = useTranslations("onboarding");
  return (
    <div className="space-y-3">
      {policies.length > 0 && (
        <div className="space-y-1.5">
          {policies.map((p) => (
            <div key={p.id} className="ba-row flex items-center justify-between px-3 py-2 text-sm">
              <span className="font-medium text-foreground">{p.name}</span>
              <span className="text-xs text-muted-foreground">{p.startTime} → {p.endTime}</span>
            </div>
          ))}
        </div>
      )}
      <StepForm action={onboardingCreatePolicyAction} done={t("policySaved")} submit={t("createPolicy")} className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor="name">{t("policyNameLabel")}</Label><Input id="name" name="name" required placeholder={t("policyNamePlaceholder")} /></div>
        <div><Label htmlFor="startTime">{t("startTimeLabel")}</Label><Input id="startTime" name="startTime" type="time" required defaultValue="08:00" /></div>
        <div><Label htmlFor="endTime">{t("endTimeLabel")}</Label><Input id="endTime" name="endTime" type="time" required defaultValue="16:00" /></div>
        <div><Label htmlFor="breakMinutes">{t("breakMinLabel")}</Label><Input id="breakMinutes" name="breakMinutes" type="number" min={0} defaultValue={60} /></div>
        <div><Label htmlFor="lateGraceMinutes">{t("lateGraceMinLabel")}</Label><Input id="lateGraceMinutes" name="lateGraceMinutes" type="number" min={0} defaultValue={10} /></div>
        <div><Label htmlFor="earlyLeaveGraceMinutes">{t("earlyLeaveGraceMinLabel")}</Label><Input id="earlyLeaveGraceMinutes" name="earlyLeaveGraceMinutes" type="number" min={0} defaultValue={0} /></div>
        <div><Label htmlFor="overtimeStartsAfterMinutes">{t("overtimeAfterMinLabel")}</Label><Input id="overtimeStartsAfterMinutes" name="overtimeStartsAfterMinutes" type="number" min={0} defaultValue={480} /></div>
      </StepForm>
    </div>
  );
}

function Step5Employees({ branches, departments, policies, employees }: { branches: Branch[]; departments: Department[]; policies: ShiftPolicy[]; employees: Employee[] }) {
  const t = useTranslations("onboarding");
  return (
    <div className="space-y-3">
      {employees.length > 0 && <p className="text-sm text-muted-foreground">{t("employeesAdded", { count: employees.length })}</p>}
      <EmployeeForm branches={branches} departments={departments} policies={policies} />
      <Link href="/employees" className="text-xs text-brand-accent hover:underline">{t("goToEmployeeList")}</Link>
    </div>
  );
}

function Step6Schedules({ branches, policies, employees }: { branches: Branch[]; policies: ShiftPolicy[]; employees: Employee[] }) {
  const t = useTranslations("onboarding");
  const [state, setState] = useState<{ ok?: boolean; error?: string; created?: number; skipped?: number }>({});
  const [pending, setPending] = useState(false);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [weekendDays, setWeekendDays] = useState(DEFAULT_WEEKEND_DAYS);
  const router = useRouter();

  async function onSubmit(fd: FormData) {
    setPending(true);
    const r = await bulkScheduleAction({}, fd);
    setState(r);
    setPending(false);
    if (r.ok) router.refresh();
  }

  return (
    <form action={onSubmit} className="space-y-3">
      <p className="text-sm text-muted-foreground">{t("schedulesDesc")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="branchId">{t("branchLabel")}</Label>
          <Select name="branchId" required>
            <SelectTrigger id="branchId"><SelectValue placeholder={t("selectBranch")} /></SelectTrigger>
            <SelectContent>{branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="shiftPolicyId">{t("shiftPolicyLabelFull")}</Label>
          <Select name="shiftPolicyId" required onValueChange={(policyId) => {
            const policy = policies.find((p) => p.id === policyId);
            if (policy) setWeekendDays(policy.weekendDays ?? DEFAULT_WEEKEND_DAYS);
          }}>
            <SelectTrigger id="shiftPolicyId"><SelectValue placeholder={t("selectBranch")} /></SelectTrigger>
            <SelectContent>{policies.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div><Label htmlFor="dateFrom">{t("dateFrom")}</Label><Input id="dateFrom" name="dateFrom" type="date" required /></div>
        <div><Label htmlFor="dateTo">{t("dateTo")}</Label><Input id="dateTo" name="dateTo" type="date" required /></div>
        <div className="sm:col-span-2">
          <Label>{t("employeesLabel")}</Label>
          <div className="max-h-40 overflow-y-auto rounded-md border border-border bg-card p-2 space-y-1 battend-scroll">
            {employees.length === 0 ? <p className="text-xs text-muted-foreground">{t("noEmployeesHint")}</p> : employees.map((e) => (
              <label key={e.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  value={e.id}
                  className="rounded"
                  checked={selectedEmployeeIds.includes(e.id)}
                  onChange={(event) => setSelectedEmployeeIds((current) => event.target.checked ? [...current, e.id] : current.filter((id) => id !== e.id))}
                />
                <span className="text-foreground">{e.fullName}</span>
                <span className="text-xs text-muted-foreground">{e.employeeCode}</span>
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{t("selectEmployeesHint")}</p>
          <input type="hidden" name="employeeIds" value={selectedEmployeeIds.join(",")} />
        </div>
        <div className="sm:col-span-2">
          <Label>{t("weekendDaysLabel")}</Label>
          <WeekdayPicker name="weekendDays" idPrefix="onboarding-weekend" value={weekendDays} onChange={setWeekendDays} />
        </div>
      </div>
      {state.error && <p className="text-xs text-destructive"><ServerError message={state.error} /></p>}
      {state.ok && <p className="text-xs text-brand-success">{t("createdSchedules", { created: state.created ?? 0, skipped: state.skipped ?? 0 })}</p>}
      <Button type="submit" size="sm" disabled={pending}>{pending ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : null} {t("generateSchedules")}</Button>
    </form>
  );
}

function Review({ steps }: { steps: Array<{ key: string; label: string; done: boolean }> }) {
  const t = useTranslations("onboarding");
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t("setupProgress")}</p>
      <ul className="space-y-1.5">
        {steps.map((s) => (
          <li key={s.key} className="flex items-center gap-3 text-sm">
            {s.done ? <CheckCircle2 className="h-4 w-4 text-brand-success" /> : <div className="h-4 w-4 rounded-full border border-border" />}
            <span className="text-foreground">{s.label}</span>
          </li>
        ))}
      </ul>
      <Link href="/dashboard" className="ba-action">
        {t("goToDashboard")}
      </Link>
    </div>
  );
}

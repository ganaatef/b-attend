"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createPayrollRunAction } from "../../actions";
import { Info } from "lucide-react";
import { ServerError } from "@/components/forms/ServerError";
import { PageHeader } from "@/components/app/PageHeader";
import { Banknote } from "lucide-react";

const monthKeys = ["", "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"] as const;

function SubmitButton() {
  const { pending } = useFormStatus();
  const t = useTranslations("hrPayrollRuns");
  return (
    <Button type="submit" size="sm" disabled={pending}>
      {pending ? t("creating") : t("createRun")}
    </Button>
  );
}

type RunState = { ok: boolean; error?: string; missing?: Array<{ id: string; name: string; code: string }> };

export function NewPayrollRunForm({ currentMonth, currentYear }: { currentMonth: number; currentYear: number }) {
  const router = useRouter();
  const t = useTranslations("hrPayrollRuns");
  // Kept when the run is refused, so a retry is for the same month.
  const [month, setMonth] = useState(String(currentMonth));
  const [year, setYear] = useState(String(currentYear));
  const [state, formAction] = useActionState<RunState, FormData>(
    async (prev, formData: FormData) => {
      const result = await createPayrollRunAction(prev, formData);
      if (result.ok) {
        if (result.warnings && result.warnings.length > 0) {
          alert(t("createdWarnings", { warnings: result.warnings.join("\n") }));
        }
        router.push(`/hr/payroll-runs/${result.id}`);
      }
      return result;
    },
    { ok: false, error: "" }
  );


  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title={t("newPayrollRun")}
        icon={Banknote}
        back={{ href: "/hr/payroll-runs", label: t("title") }}
      />

      <Card className="border-border bg-blue-50/30 border-blue-200">
        <CardContent className="pt-4 pb-4">
          <div className="flex items-start gap-2">
            <Info className="h-4 w-4 text-blue-500 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs text-blue-700">
                {t("linesInfo")}
              </p>
              <p className="text-xs text-blue-500 mt-1">
                {t("taxNoteShort")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold text-foreground">{t("runDetails")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-4">
            {state.error && !state.missing && <p role="alert" className="text-sm text-destructive"><ServerError message={state.error} /></p>}
            {state.missing && (
              <div role="alert" className="rounded-lg border-2 border-destructive bg-destructive/5 p-4">
                <p className="text-base font-bold text-destructive">{t("missingProfilesTitle", { count: state.missing.length })}</p>
                <p className="mt-1 text-sm text-foreground">{t("missingProfilesBody")}</p>
                <ul className="mt-3 max-h-[17.5rem] divide-y divide-border overflow-y-auto">
                  {state.missing.map((person) => (
                    <li key={person.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span>{person.name} <bdi className="text-muted-foreground">{person.code}</bdi></span>
                      <Link href={`/hr/payroll-profiles/new?employeeId=${person.id}`} target="_blank" className="font-medium underline">{t("missingProfilesAdd")}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="month">{t("month")} *</Label>
                <select
                  id="month"
                  name="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  required
                  className="flex h-9 w-full rounded-lg border border-input bg-card px-3 py-1 text-sm"
                >
                  {monthKeys.slice(1).map((key, i) => (
                    <option key={i + 1} value={i + 1}>
                      {t(key)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="year">{t("year")} *</Label>
                <Input
                  id="year"
                  name="year"
                  type="number"
                  min={2020}
                  max={2050}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="notes">{t("notes")}</Label>
              <textarea
                id="notes"
                name="notes"
                rows={3}
                className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm"
                placeholder={t("optionalNotes")}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Link href="/hr/payroll-runs">
                <Button type="button" variant="outline" size="sm">
                  {t("cancelRun")}
                </Button>
              </Link>
              <SubmitButton />
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

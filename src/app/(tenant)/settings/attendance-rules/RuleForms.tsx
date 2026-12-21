"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { addEgyptTemplateAction, createAttendanceRuleAction, deleteAttendanceRuleAction, toggleAttendanceRuleAction } from "./actions";

const TRIGGERS = ["LATE", "EARLY_LEAVE", "ABSENT", "MISSING_CLOCK_OUT", "PERFECT_ATTENDANCE"] as const;
type Trigger = (typeof TRIGGERS)[number];

export function TemplateButton() {
  const t = useTranslations("attendanceRules");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <Button
        type="button"
        disabled={pending}
        onClick={() => start(async () => {
          const result = await addEgyptTemplateAction();
          if (!result.ok) setError(t(`error_${result.errorCode ?? "UNEXPECTED"}`));
          router.refresh();
        })}
      >
        {pending ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
        {t("addTemplate")}
      </Button>
      <p className="text-xs text-muted-foreground">{t("templateHint")}</p>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

export function RuleRowActions({ ruleId, active }: { ruleId: string; active: boolean }) {
  const t = useTranslations("attendanceRules");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-3">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">{active ? t("on") : t("off")}</span>
        <Switch
          checked={active}
          disabled={pending}
          aria-label={t("toggle")}
          onCheckedChange={(value) => start(async () => { await toggleAttendanceRuleAction(ruleId, value); router.refresh(); })}
        />
      </label>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={pending}
        aria-label={t("delete")}
        onClick={() => {
          if (!window.confirm(t("deleteConfirm"))) return;
          start(async () => { await deleteAttendanceRuleAction(ruleId); router.refresh(); });
        }}
      >
        <Trash2 className="h-4 w-4 text-destructive" />
      </Button>
    </div>
  );
}

export function AddRuleForm({ currency }: { currency: string }) {
  const t = useTranslations("attendanceRules");
  const router = useRouter();
  const [state, action, pending] = useActionState(async (prev: { ok: boolean; errorCode?: string }, formData: FormData) => {
    const result = await createAttendanceRuleAction(prev, formData);
    if (result.ok) router.refresh();
    return result;
  }, { ok: false });
  const [trigger, setTrigger] = useState<Trigger>("LATE");
  const [amountType, setAmountType] = useState<"DAY_FRACTION" | "FIXED">("DAY_FRACTION");
  const hasBand = trigger === "LATE" || trigger === "EARLY_LEAVE";
  const incentive = trigger === "PERFECT_ATTENDANCE";

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="kind" value={incentive ? "INCENTIVE" : "PENALTY"} />
      <div>
        <Label>{t("whenLabel")}</Label>
        <div className="mt-1 flex flex-wrap gap-2">
          {TRIGGERS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setTrigger(value)}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${trigger === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}
            >
              {t(`trigger_${value}`)}
            </button>
          ))}
        </div>
        <input type="hidden" name="trigger" value={trigger} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {hasBand || incentive ? (
          <div>
            <Label htmlFor="minMinutes">{incentive ? t("graceLabel") : t("minLabel")}</Label>
            <Input id="minMinutes" name="minMinutes" type="number" min={0} max={1440} defaultValue={incentive ? 5 : 15} dir="ltr" />
          </div>
        ) : <input type="hidden" name="minMinutes" value="0" />}
        {hasBand ? (
          <div>
            <Label htmlFor="maxMinutes">{t("maxLabel")}</Label>
            <Input id="maxMinutes" name="maxMinutes" type="number" min={0} max={1440} placeholder={t("noLimit")} dir="ltr" />
          </div>
        ) : <input type="hidden" name="maxMinutes" value="" />}
        {!incentive ? (
          <>
            <div>
              <Label htmlFor="fromOccurrence">{t("fromLabel")}</Label>
              <Input id="fromOccurrence" name="fromOccurrence" type="number" min={1} max={31} defaultValue={1} dir="ltr" />
            </div>
            <div>
              <Label htmlFor="toOccurrence">{t("toLabel")}</Label>
              <Input id="toOccurrence" name="toOccurrence" type="number" min={1} max={31} placeholder={t("noLimit")} dir="ltr" />
            </div>
          </>
        ) : (
          <>
            <input type="hidden" name="fromOccurrence" value="1" />
            <input type="hidden" name="toOccurrence" value="1" />
          </>
        )}
      </div>

      <div>
        <Label>{incentive ? t("rewardLabel") : t("penaltyLabel")}</Label>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {(["DAY_FRACTION", "FIXED"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setAmountType(value)}
              className={`rounded-full border px-4 py-2 text-sm font-medium ${amountType === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}
            >
              {value === "DAY_FRACTION" ? t("typeDays") : t("typeFixed", { currency })}
            </button>
          ))}
          <input type="hidden" name="amountType" value={amountType} />
          <Input name="value" type="number" min={0} step={amountType === "DAY_FRACTION" ? 0.25 : 1} defaultValue={amountType === "DAY_FRACTION" ? 0.25 : 100} className="w-32" dir="ltr" />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{amountType === "DAY_FRACTION" ? t("daysHint") : t("fixedHint")}</p>
      </div>

      {state.errorCode ? <p className="text-sm text-destructive">{t(`error_${state.errorCode}`)}</p> : null}
      {state.ok ? <p className="text-sm text-emerald-700">{t("added")}</p> : null}
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Plus className="me-2 h-4 w-4" />}
        {t("addButton")}
      </Button>
    </form>
  );
}

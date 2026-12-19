"use client";

/**
 * Department create / edit form with the employee numbering fields
 * (code prefix, first number, optional last number) and a live preview of
 * the codes the department will issue. Used by /departments and
 * /hr/departments; each page passes its own server action.
 */
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatEmployeeCode, isValidCodePrefix, normalizeCodePrefix } from "@/lib/employee-codes";

export type DepartmentFormState = { ok: boolean; error?: string; errorCode?: string; conflictName?: string };
type Action = (prev: DepartmentFormState, formData: FormData) => Promise<DepartmentFormState>;

export function DepartmentNumberingForm({
  action,
  mode,
  idPrefix,
  defaults,
}: {
  action: Action;
  mode: "create" | "edit";
  /** Makes input ids unique when several forms are on one page. */
  idPrefix: string;
  defaults?: { code?: string | null; start?: number | null; end?: number | null };
}) {
  const t = useTranslations("departmentCodes");
  const [state, formAction, pending] = useActionState(action, { ok: false });
  const [code, setCode] = useState(defaults?.code ?? "");
  const [start, setStart] = useState(defaults?.start != null ? String(defaults.start) : "");

  const errorText = (() => {
    switch (state.errorCode) {
      case "INVALID_PREFIX": return t("errorInvalidPrefix");
      case "INVALID_START": return t("errorInvalidStart");
      case "INVALID_END": return t("errorInvalidEnd");
      case "END_BEFORE_START": return t("errorEndBeforeStart");
      case "END_WITHOUT_START": return t("errorEndWithoutStart");
      case "RANGE_CONFLICT": return t("errorRangeConflict", { name: state.conflictName ?? "" });
      default: return state.error;
    }
  })();

  const prefix = normalizeCodePrefix(code);
  const startNum = /^\d+$/.test(start.trim()) ? Number(start.trim()) : null;
  const preview = startNum !== null && startNum >= 1 && isValidCodePrefix(prefix)
    ? t("preview", { first: formatEmployeeCode(prefix, startNum), second: formatEmployeeCode(prefix, startNum + 1) })
    : t("previewNone");

  const id = (name: string) => `${idPrefix}-${name}`;

  return (
    <form
      action={formAction}
      onReset={() => {
        setCode(defaults?.code ?? "");
        setStart(defaults?.start != null ? String(defaults.start) : "");
      }}
      className="space-y-2"
    >
      <div className="grid gap-2 sm:grid-cols-4">
        {mode === "create" && (
          <div>
            <Label htmlFor={id("name")} className="text-xs">{t("nameLabel")}</Label>
            <Input id={id("name")} name="name" required placeholder={t("namePlaceholder")} />
          </div>
        )}
        <div>
          <Label htmlFor={id("code")} className="text-xs">{t("prefixLabel")}</Label>
          <Input
            id={id("code")}
            name="code"
            dir="ltr"
            maxLength={8}
            autoCapitalize="characters"
            placeholder={t("prefixPlaceholder")}
            defaultValue={defaults?.code ?? ""}
            onChange={(e) => setCode(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={id("start")} className="text-xs">{t("startLabel")}</Label>
          <Input
            id={id("start")}
            name="employeeCodeStart"
            dir="ltr"
            inputMode="numeric"
            pattern="[0-9]*"
            placeholder={t("startPlaceholder")}
            defaultValue={defaults?.start ?? ""}
            onChange={(e) => setStart(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={id("end")} className="text-xs">{t("endLabel")}</Label>
          <Input
            id={id("end")}
            name="employeeCodeEnd"
            dir="ltr"
            inputMode="numeric"
            pattern="[0-9]*"
            placeholder={t("endPlaceholder")}
            defaultValue={defaults?.end ?? ""}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t("prefixHint")}</p>
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xs font-medium text-foreground"><bdi>{preview}</bdi></p>
        {errorText && !state.ok && <p className="text-xs text-destructive">{errorText}</p>}
        {state.ok && <p className="text-xs text-brand-success">{mode === "create" ? t("added") : t("saved")}</p>}
        <Button type="submit" size="sm" disabled={pending} className="ms-auto">
          {pending ? <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> {t("saving")}</> : mode === "create" ? t("addBtn") : t("saveBtn")}
        </Button>
      </div>
    </form>
  );
}

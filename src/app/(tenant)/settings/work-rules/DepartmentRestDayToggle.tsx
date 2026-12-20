"use client";

import { useOptimistic, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Switch } from "@/components/ui/switch";
import { setDepartmentRestDayClockAction } from "./actions";

export function DepartmentRestDayToggle({ departmentId, name, allowed }: { departmentId: string; name: string; allowed: boolean }) {
  const t = useTranslations("workRules");
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useOptimistic(allowed);
  return (
    <label className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
      <span className="min-w-0">
        <span className="block font-medium text-foreground">{name}</span>
        <span className="block text-xs text-muted-foreground">{value ? t("restDayAllowed") : t("restDayBlocked")}</span>
      </span>
      <Switch
        checked={value}
        disabled={pending}
        aria-label={t("restDayToggleLabel", { name })}
        onCheckedChange={(checked) => startTransition(async () => {
          setValue(checked);
          await setDepartmentRestDayClockAction(departmentId, checked);
        })}
      />
    </label>
  );
}

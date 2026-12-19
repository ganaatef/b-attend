"use client";

import { useLocale } from "next-intl";
import { Checkbox } from "@/components/ui/checkbox";
import { weekdayLabelsAr, weekdayLabelsEn } from "@/lib/locale-display";
import { WEEKDAY_CODES, parseWeekendDays, serializeWeekendDays } from "@/lib/weekdays";

/**
 * Day-of-week checkboxes that submit the selected days in the stored format
 * ("FRIDAY" / "FRIDAY,SATURDAY") through one hidden input.
 */
export function WeekdayPicker({
  name,
  value,
  onChange,
  idPrefix = name,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  idPrefix?: string;
}) {
  const locale = useLocale();
  const labels = locale === "ar" ? weekdayLabelsAr : weekdayLabelsEn;
  const selected = new Set<string>(parseWeekendDays(value));

  function toggle(day: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(day);
    else next.delete(day);
    onChange(serializeWeekendDays(next));
  }

  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1" role="group">
      <input type="hidden" name={name} value={serializeWeekendDays(selected)} />
      {WEEKDAY_CODES.map((day) => {
        const id = `${idPrefix}-${day.toLowerCase()}`;
        return (
          <label key={day} htmlFor={id} className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
            <Checkbox id={id} checked={selected.has(day)} onCheckedChange={(checked) => toggle(day, checked === true)} />
            {labels[day] ?? day}
          </label>
        );
      })}
    </div>
  );
}

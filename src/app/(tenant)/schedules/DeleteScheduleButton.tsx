"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { deleteScheduleAction } from "../actions";

/**
 * Deletes one schedule after the browser's confirm dialog. This has to be a
 * client component: the schedules page is a server component, and an inline
 * function passed to a form there crashed the page on any day with a schedule.
 */
export function DeleteScheduleButton({ scheduleId }: { scheduleId: string }) {
  const t = useTranslations("schedules");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function onClick() {
    if (!window.confirm(t("deleteConfirm"))) return;
    startTransition(async () => {
      await deleteScheduleAction(scheduleId);
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      aria-label={t("deleteSchedule")}
      className="p-1 text-destructive hover:text-destructive/80 disabled:opacity-50"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );
}

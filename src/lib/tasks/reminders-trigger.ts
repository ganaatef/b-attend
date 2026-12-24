/**
 * Until the deployment has a scheduler, recurring tasks are generated and
 * due-soon reminders sent when task lists or the staff app open (after the
 * response, never blocking it). Both are safe to run any number of times.
 */
import { after } from "next/server";
import { recordAbsences } from "@/lib/attendance/record-absences";
import { closePastChecklists } from "./checklists";
import { sendDueTaskReminders } from "./service";
import { generateRecurringTasks } from "./recurrence";

export function remindDueTasksSoon(companyId: string) {
  try {
    after(async () => {
      try {
        await recordAbsences(companyId);
        await generateRecurringTasks({ companyId });
        await closePastChecklists({ companyId });
        await sendDueTaskReminders({ companyId });
      } catch (error) {
        console.error("[tasks] due reminders failed", error);
      }
    });
  } catch {
    // Outside a request (tests, scripts): nothing to schedule.
  }
}

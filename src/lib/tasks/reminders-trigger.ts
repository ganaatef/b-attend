/**
 * Until the deployment has a scheduler, due-soon reminders are sent when task
 * lists are opened (after the response, never blocking it). Each reminder is
 * sent once per task, so repeated runs are harmless.
 */
import { after } from "next/server";
import { sendDueTaskReminders } from "./service";

export function remindDueTasksSoon(companyId: string) {
  try {
    after(async () => {
      try {
        await sendDueTaskReminders({ companyId });
      } catch (error) {
        console.error("[tasks] due reminders failed", error);
      }
    });
  } catch {
    // Outside a request (tests, scripts): nothing to schedule.
  }
}

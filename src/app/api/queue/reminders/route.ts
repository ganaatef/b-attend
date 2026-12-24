/** Vercel Queues calls this when a phone's next reminder is due (vercel.json). */
import { fireReminder, reminderQueue, type ReminderWake } from "@/lib/notifications/phone-reminders";

export const POST = reminderQueue.handleCallback<ReminderWake>(
  async (message) => { await fireReminder(message); },
  { retry: (_error, metadata) => (metadata.deliveryCount > 5 ? { acknowledge: true } : { afterSeconds: 30 }) },
);

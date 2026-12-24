/**
 * Timed reminders for the iPhone (Home Screen) version. Android keeps its own
 * alarms; a web app cannot, so the phone hands over the times it wants and the
 * server sends a push at each one. The push carries only the time: what it says
 * (a shift, a private note) is kept on the phone and never reaches the server.
 *
 * One queued message per phone, for its next time only: it wakes the server,
 * which sends the push and queues the following one. A message whose time is
 * no longer the phone's next one does nothing.
 */
import { Queue } from "@vercel/queue";
import { db } from "@/lib/db";
import { sendWebPush } from "./web-push";

/** Follows the live deployment: a message queued before an update is handled after it. */
export const reminderQueue = new Queue();
export const REMINDER_TOPIC = "phone-reminders";
export const MAX_REMINDERS = 200;
/** The queue holds a message for 7 days; a later time is reached in hops. */
const MAX_DELAY_S = 6 * 24 * 3600;
/** Later than this it is no longer a reminder. */
const TOO_LATE_MS = 20 * 60_000;

export type ReminderWake = { deviceId: string; at: string };
type Enqueue = (message: ReminderWake, delaySeconds: number) => Promise<void>;

const queue: Enqueue = async (message, delaySeconds) => {
  // Only Vercel runs the queue; elsewhere (tests, a laptop) nothing is timed.
  if (process.env.VERCEL !== "1") return;
  await reminderQueue.send(REMINDER_TOPIC, message, { delaySeconds, retentionSeconds: delaySeconds + 24 * 3600 });
};

const wake = (deviceId: string, at: Date, now: Date, enqueue: Enqueue) =>
  enqueue({ deviceId, at: at.toISOString() }, Math.min(MAX_DELAY_S, Math.max(0, Math.ceil((at.getTime() - now.getTime()) / 1000))));

/** Replaces the phone's times. False: this phone is not registered for this person. */
export async function setReminders(params: { token: string; userId: string; companyId: string; times: Date[] }, now = new Date(), enqueue: Enqueue = queue): Promise<boolean> {
  const device = await db.pushDevice.findFirst({ where: { token: params.token, userId: params.userId, companyId: params.companyId, platform: "web" }, select: { id: true, nextReminderAt: true } });
  if (!device) return false;
  const times = [...new Set(params.times.map((t) => t.getTime()))].filter((t) => t > now.getTime()).sort((a, b) => a - b).slice(0, MAX_REMINDERS).map((t) => new Date(t));
  const next = times[0] ?? null;
  // Already queued for that time: only the list changes.
  if (next && device.nextReminderAt?.getTime() !== next.getTime()) await wake(device.id, next, now, enqueue);
  await db.pushDevice.update({ where: { id: device.id }, data: { reminders: times, nextReminderAt: next } });
  return true;
}

/** A queued message came up. */
export async function fireReminder(message: ReminderWake, now = new Date(), enqueue: Enqueue = queue, push: typeof sendWebPush = sendWebPush): Promise<"sent" | "stale" | "later" | "skipped"> {
  const at = new Date(message.at);
  const device = await db.pushDevice.findUnique({ where: { id: message.deviceId }, select: { id: true, token: true, reminders: true, nextReminderAt: true } });
  if (!device || Number.isNaN(at.getTime()) || device.nextReminderAt?.getTime() !== at.getTime()) return "stale";
  if (at.getTime() > now.getTime() + 30_000) {
    await wake(device.id, at, now, enqueue);
    return "later";
  }
  const rest = device.reminders.filter((t) => t.getTime() > Math.max(at.getTime(), now.getTime()));
  const next = rest[0] ?? null;
  if (next) await wake(device.id, next, now, enqueue);
  // The queue may deliver twice: whoever moves the phone on sends the push.
  const mine = await db.pushDevice.updateMany({ where: { id: device.id, nextReminderAt: at }, data: { reminders: rest, nextReminderAt: next } });
  if (mine.count === 0) return "stale";
  if (now.getTime() - at.getTime() > TOO_LATE_MS) return "skipped";
  const result = await push(device.token, { at: at.getTime() }, 1200);
  if (result === "gone") await db.pushDevice.deleteMany({ where: { id: device.id, token: device.token } });
  return result === "sent" ? "sent" : "skipped";
}

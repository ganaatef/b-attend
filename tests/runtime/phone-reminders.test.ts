/** Timed reminders on iPhone: one queued message per phone, only times on the server. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { fireReminder, setReminders, type ReminderWake } from "@/lib/notifications/phone-reminders";

const db = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const NOW = new Date("2026-06-01T06:00:00Z");
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const token = `web-token-${suffix}-long-enough`;
let companyId: string;
let userId: string;
let deviceId: string;
let queued: Array<ReminderWake & { delay: number }>;
const enqueue = async (message: ReminderWake, delay: number) => { queued.push({ ...message, delay }); };
const push = vi.fn(async (): Promise<"sent" | "gone" | "failed"> => "sent");
const set = (minutes: number[], now = NOW) => setReminders({ token, userId, companyId, times: minutes.map(at) }, now, enqueue);
const fire = (minutes: number, now = at(minutes)) => fireReminder({ deviceId, at: at(minutes).toISOString() }, now, enqueue, push);

beforeAll(async () => {
  companyId = (await db.tenant.create({ data: { name: "rem", slug: `rem-${suffix}`, ownerEmail: `o-${suffix}@rem.test`, ownerName: "O", ownerPhone: "+201000000000", status: "ACTIVE" } })).id;
  userId = (await db.user.create({ data: { companyId, name: "u", email: `u-${suffix}@rem.test`, passwordHash: "x", role: "EMPLOYEE", status: "ACTIVE" } })).id;
});
beforeEach(async () => {
  queued = [];
  push.mockReset().mockResolvedValue("sent");
  await db.pushDevice.deleteMany({ where: { companyId } });
  deviceId = (await db.pushDevice.create({ data: { companyId, userId, token, platform: "web" } })).id;
});
afterAll(async () => {
  await db.pushDevice.deleteMany({ where: { companyId } });
  await db.user.deleteMany({ where: { companyId } });
  await db.tenant.delete({ where: { id: companyId } });
  await db.$disconnect();
});

describe("reminders on iPhone", () => {
  it("queues the next time only, then the one after it", async () => {
    expect(await set([60, 30, 60, -5])).toBe(true);
    expect(queued).toEqual([{ deviceId, at: at(30).toISOString(), delay: 1800 }]);
    expect(await fire(30)).toBe("sent");
    expect(push).toHaveBeenCalledWith(token, { at: at(30).getTime() }, 1200);
    expect(queued[1]).toEqual({ deviceId, at: at(60).toISOString(), delay: 1800 });
    expect(await fire(60)).toBe("sent");
    expect(queued).toHaveLength(2);
    expect(await db.pushDevice.findUnique({ where: { id: deviceId } })).toMatchObject({ reminders: [], nextReminderAt: null });
  });

  it("drops what the phone cancelled (clocked in) and sends once when delivered twice", async () => {
    await set([30, 60]);
    await set([60]);
    expect(await fire(30)).toBe("stale");
    expect(await fire(60)).toBe("sent");
    expect(await fire(60)).toBe("stale");
    expect(push).toHaveBeenCalledOnce();
    await set([90]);
    await set([]);
    expect(await fire(90)).toBe("stale");
  });

  it("sends once when two deliveries run at the same moment", async () => {
    await set([30]);
    const results = await Promise.all([fire(30), fire(30)]);
    expect(results.sort()).toEqual(["sent", "stale"]);
    expect(push).toHaveBeenCalledOnce();
  });

  it("does not queue the same next time again", async () => {
    await set([30, 60]);
    await set([30, 90]);
    expect(queued).toHaveLength(1);
  });

  it("reaches a time beyond the queue's limit in hops", async () => {
    const far = 10 * 24 * 60;
    await set([far]);
    expect(queued[0].delay).toBe(6 * 24 * 3600);
    expect(await fire(far, at(6 * 24 * 60))).toBe("later");
    expect(queued[1].delay).toBe(4 * 24 * 3600);
    expect(push).not.toHaveBeenCalled();
  });

  it("stays quiet when very late, and forgets a phone that is gone", async () => {
    await set([30, 120]);
    expect(await fire(30, at(75))).toBe("skipped");
    expect(push).not.toHaveBeenCalled();
    push.mockResolvedValue("gone");
    await fire(120);
    expect(await db.pushDevice.count({ where: { id: deviceId } })).toBe(0);
  });

  it("refuses someone else's phone, or one that keeps its own alarms", async () => {
    expect(await setReminders({ token, userId: "other", companyId, times: [at(30)] }, NOW, enqueue)).toBe(false);
    expect(await setReminders({ token, userId, companyId: "other", times: [at(30)] }, NOW, enqueue)).toBe(false);
    await db.pushDevice.update({ where: { id: deviceId }, data: { platform: "android" } });
    expect(await set([30])).toBe(false);
    expect(queued).toHaveLength(0);
  });
});

/** Whether a company may start its own trial from /signup right now. */
import { db } from "@/lib/db";
import { emailConfigured } from "@/lib/email/transactional";

/** More than this in a day is not customers; the rest go to the request list for a person to look at. */
const DAILY_LIMIT = 50;

/**
 * On only when the platform owner turned it on AND emails can be sent: the
 * emailed link is what proves the address belongs to whoever signed up.
 */
export async function selfSignupOpen(): Promise<boolean> {
  if (!emailConfigured()) return false;
  const settings = await db.systemSetting.findUnique({ where: { isMain: true }, select: { selfSignupEnabled: true } });
  if (!settings?.selfSignupEnabled) return false;
  const today = await db.lead.count({ where: { sourcePage: "SIGNUP", tenantId: { not: null }, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  return today < DAILY_LIMIT;
}

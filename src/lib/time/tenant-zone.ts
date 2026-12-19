/**
 * Server-side lookup of a company's configured time zone
 * (CompanySettings.timezone, Africa/Cairo when unset or invalid).
 * Memoised per request with React `cache`, so a page and the helpers it calls
 * share one query.
 */

import { cache } from "react";
import { db } from "@/lib/db";
import { resolveTimeZone } from "./tenant-time";

export const getCompanyTimeZone = cache(async (companyId: string): Promise<string> => {
  const settings = await db.companySettings.findUnique({ where: { companyId }, select: { timezone: true } });
  return resolveTimeZone(settings?.timezone);
});

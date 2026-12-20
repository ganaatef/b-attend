"use server";

import { requirePermission } from "@/lib/auth/authorization";
import { resolveMapsLink } from "@/lib/geo/resolve-maps-link";
import type { ParsedLocation } from "@/lib/geo/parse-location";

/**
 * Reads coordinates from a Google Maps share link that hides them behind a
 * redirect (maps.app.goo.gl). Only people who can manage branches may call it.
 */
export async function resolveMapsLinkAction(link: string): Promise<ParsedLocation> {
  try {
    await requirePermission("branches.manage");
  } catch {
    return { ok: false, reason: "not_found" };
  }
  if (typeof link !== "string" || link.length > 2048) return { ok: false, reason: "not_found" };
  return resolveMapsLink(link);
}

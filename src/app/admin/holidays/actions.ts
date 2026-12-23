"use server";

/** The platform's official holidays. Every change reaches all companies. */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { logPlatformEvent } from "@/lib/auth/audit";
import { canViewPlatformPage } from "@/lib/auth/platform-pages";
import { egyptHolidays } from "@/lib/attendance/holiday-presets";
import { addOfficialHolidays, announceHolidayChange, removeOfficialHoliday, updateOfficialHoliday } from "@/lib/attendance/official-holidays";
import { dayKeyFromYmd, isYmd, ymdFromDayKey } from "@/lib/time/tenant-time";

export type OfficialHolidayState = { ok: boolean; code?: "SAVED" | "ADDED" | "REMOVED" | "INVALID" | "DUPLICATE_DATE" | "NOT_FOUND" | "FAILED"; count?: number };

async function admin() {
  const s = await getSession();
  if (!s || s.kind !== "platform" || !canViewPlatformPage("holidays", s.role)) throw new Error("FORBIDDEN");
  return s;
}

const Input = z.object({ ymd: z.string().refine(isYmd), nameAr: z.string().trim().min(2).max(120), name: z.string().trim().max(120), estimated: z.boolean() });
function read(formData: FormData) {
  const parsed = Input.safeParse({ ymd: formData.get("date"), nameAr: formData.get("nameAr"), name: formData.get("name") ?? "", estimated: formData.get("estimated") === "true" });
  return parsed.success ? { ...parsed.data, name: parsed.data.name || parsed.data.nameAr } : null;
}

export async function addOfficialHolidayAction(_prev: OfficialHolidayState, formData: FormData): Promise<OfficialHolidayState> {
  const s = await admin();
  const input = read(formData);
  if (!input) return { ok: false, code: "INVALID" };
  const { added } = await addOfficialHolidays([input]);
  if (added.length === 0) return { ok: false, code: "DUPLICATE_DATE" };
  await logPlatformEvent({ actorId: s.sub, actorEmail: s.email, action: "OFFICIAL_HOLIDAY_ADDED", entityType: "OfficialHoliday", entityId: added[0].id, afterData: input });
  revalidatePath("/admin/holidays");
  return { ok: true, code: "ADDED", count: 1 };
}

export async function addEgyptYearAction(year: number): Promise<OfficialHolidayState> {
  const s = await admin();
  if (!Number.isInteger(year) || year < 2026 || year > 2099) return { ok: false, code: "INVALID" };
  const { added } = await addOfficialHolidays(egyptHolidays(year));
  await logPlatformEvent({ actorId: s.sub, actorEmail: s.email, action: "OFFICIAL_HOLIDAY_ADDED", entityType: "OfficialHoliday", reason: `Egypt ${year}: ${added.length}` });
  revalidatePath("/admin/holidays");
  return { ok: true, code: "ADDED", count: added.length };
}

export async function updateOfficialHolidayAction(id: string, _prev: OfficialHolidayState, formData: FormData): Promise<OfficialHolidayState> {
  const s = await admin();
  const input = read(formData);
  if (!input) return { ok: false, code: "INVALID" };
  const result = await updateOfficialHoliday(id, input);
  if (!result.ok) return { ok: false, code: result.error };
  await logPlatformEvent({ actorId: s.sub, actorEmail: s.email, action: "OFFICIAL_HOLIDAY_UPDATED", entityType: "OfficialHoliday", entityId: id, beforeData: { date: ymdFromDayKey(result.before.date), nameAr: result.before.nameAr }, afterData: { ...input, companies: result.companies.length } });
  if (result.moved && formData.get("announce") === "true") await announceHolidayChange(result.companies, { nameAr: input.nameAr, from: result.before.date, to: dayKeyFromYmd(input.ymd) });
  revalidatePath("/admin/holidays");
  return { ok: true, code: "SAVED", count: result.companies.length };
}

export async function removeOfficialHolidayAction(id: string, announce: boolean): Promise<OfficialHolidayState> {
  const s = await admin();
  const result = await removeOfficialHoliday(id);
  if (!result) return { ok: false, code: "NOT_FOUND" };
  await logPlatformEvent({ actorId: s.sub, actorEmail: s.email, action: "OFFICIAL_HOLIDAY_REMOVED", entityType: "OfficialHoliday", entityId: id, beforeData: { date: ymdFromDayKey(result.before.date), nameAr: result.before.nameAr }, afterData: { companies: result.companies.length } });
  if (announce) await announceHolidayChange(result.companies, { nameAr: result.before.nameAr, from: result.before.date, to: null });
  revalidatePath("/admin/holidays");
  return { ok: true, code: "REMOVED", count: result.companies.length };
}

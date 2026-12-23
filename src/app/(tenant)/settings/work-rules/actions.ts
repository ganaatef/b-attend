"use server";

/**
 * Work rules settings: public holidays, rest-day attendance per department,
 * and the company's overtime / holiday-work pay rules.
 * Everything here needs company.settings.manage (owner and HR admin).
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { recalculateCompanyDate } from "@/lib/attendance/engine";
import { giveOfficialHolidays, recalculateHolidayDays } from "@/lib/attendance/official-holidays";
import { egyptHolidays2027 } from "@/lib/attendance/holiday-presets";
import { dayKeyFromYmd, isYmd, tenantYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { isCloseDay } from "@/lib/hr/payroll-period";
import { DEVICE_LOCK_MODES } from "@/lib/attendance/device-lock";
import { nextRequestsFrom } from "@/lib/attendance/overtime-requests";

export type WorkRulesActionState = { ok: boolean; error?: string; errorCode?: string; added?: number; skipped?: number };

async function requireSettingsManager() {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) throw new Error("UNAUTHENTICATED");
  const decision = await evaluatePermission({
    companyId: s.tenantId,
    userId: s.sub,
    legacyRole: s.role,
    permission: "company.settings.manage",
  });
  if (!decision.allowed) throw new Error("PERMISSION_DENIED:company.settings.manage");
  return { ...s, tenantId: s.tenantId };
}

function revalidateWorkRules() {
  revalidatePath("/settings/work-rules");
  revalidatePath("/schedules");
  revalidatePath("/my-schedule");
}

/** Attendance already recorded on a past or current date is recalculated. */
async function recalcIfPast(companyId: string, ymd: string) {
  const timeZone = await getCompanyTimeZone(companyId);
  if (ymd <= tenantYmd(new Date(), timeZone)) await recalculateCompanyDate(companyId, ymd, timeZone);
}

const HolidaySchema = z.object({
  date: z.string().refine(isYmd, "Invalid date"),
  name: z.string().trim().min(2).max(120),
  nameAr: z.string().trim().max(120).optional(),
  paid: z.boolean(),
});

function readHoliday(formData: FormData) {
  return HolidaySchema.safeParse({
    date: formData.get("date"),
    name: formData.get("name"),
    nameAr: (formData.get("nameAr") as string | null) || undefined,
    paid: formData.get("paid") === "true" || formData.get("paid") === "on",
  });
}

export async function createHolidayAction(_prev: WorkRulesActionState, formData: FormData): Promise<WorkRulesActionState> {
  try {
    const s = await requireSettingsManager();
    const parsed = readHoliday(formData);
    if (!parsed.success) return { ok: false, errorCode: "INVALID", error: parsed.error.issues[0]?.message };
    const d = parsed.data;
    const date = dayKeyFromYmd(d.date);
    const existing = await db.publicHoliday.findUnique({ where: { companyId_date: { companyId: s.tenantId, date } } });
    if (existing) return { ok: false, errorCode: "DUPLICATE_DATE", error: "A holiday already exists on this date" };
    const holiday = await db.publicHoliday.create({
      data: { companyId: s.tenantId, date, name: d.name, nameAr: d.nameAr || null, paid: d.paid, estimated: false },
    });
    await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "PUBLIC_HOLIDAY_CREATED", entityType: "PublicHoliday", entityId: holiday.id, afterData: { date: d.date, name: d.name, nameAr: d.nameAr ?? null, paid: d.paid } });
    await recalcIfPast(s.tenantId, d.date);
    revalidateWorkRules();
    return { ok: true };
  } catch (e) {
    console.error("[work-rules] createHolidayAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

/** Edit a holiday. Saving a preset (estimated) holiday also confirms its date. */
export async function updateHolidayAction(holidayId: string, _prev: WorkRulesActionState, formData: FormData): Promise<WorkRulesActionState> {
  try {
    const s = await requireSettingsManager();
    const holiday = await db.publicHoliday.findFirst({ where: { id: holidayId, companyId: s.tenantId } });
    if (!holiday) return { ok: false, errorCode: "NOT_FOUND", error: "Holiday not found" };
    const parsed = readHoliday(formData);
    if (!parsed.success) return { ok: false, errorCode: "INVALID", error: parsed.error.issues[0]?.message };
    const d = parsed.data;
    const date = dayKeyFromYmd(d.date);
    const clash = await db.publicHoliday.findFirst({ where: { companyId: s.tenantId, date, id: { not: holidayId } }, select: { id: true } });
    if (clash) return { ok: false, errorCode: "DUPLICATE_DATE", error: "A holiday already exists on this date" };
    const oldYmd = ymdFromDayKey(holiday.date);
    await db.publicHoliday.update({
      where: { id: holidayId },
      // Its own date or pay: the platform's calendar no longer moves it.
      data: { date, name: d.name, nameAr: d.nameAr || null, paid: d.paid, estimated: false, ...(holiday.officialId && (oldYmd !== d.date || holiday.paid !== d.paid) ? { customized: true } : {}) },
    });
    await logTenantEvent({
      companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "PUBLIC_HOLIDAY_UPDATED", entityType: "PublicHoliday", entityId: holidayId,
      beforeData: { date: oldYmd, name: holiday.name, nameAr: holiday.nameAr, paid: holiday.paid, estimated: holiday.estimated },
      afterData: { date: d.date, name: d.name, nameAr: d.nameAr ?? null, paid: d.paid, estimated: false },
    });
    await recalcIfPast(s.tenantId, oldYmd);
    if (oldYmd !== d.date) await recalcIfPast(s.tenantId, d.date);
    revalidateWorkRules();
    return { ok: true };
  } catch (e) {
    console.error("[work-rules] updateHolidayAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

export async function deleteHolidayAction(holidayId: string): Promise<WorkRulesActionState> {
  try {
    const s = await requireSettingsManager();
    const holiday = await db.publicHoliday.findFirst({ where: { id: holidayId, companyId: s.tenantId } });
    if (!holiday) return { ok: false, errorCode: "NOT_FOUND", error: "Holiday not found" };
    await db.publicHoliday.delete({ where: { id: holidayId } });
    const ymd = ymdFromDayKey(holiday.date);
    await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "PUBLIC_HOLIDAY_DELETED", entityType: "PublicHoliday", entityId: holidayId, beforeData: { date: ymd, name: holiday.name } });
    await recalcIfPast(s.tenantId, ymd);
    revalidateWorkRules();
    return { ok: true };
  } catch (e) {
    console.error("[work-rules] deleteHolidayAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

/** Back to the official date after the company had chosen its own. */
export async function followOfficialHolidayAction(holidayId: string): Promise<WorkRulesActionState> {
  try {
    const s = await requireSettingsManager();
    const holiday = await db.publicHoliday.findFirst({ where: { id: holidayId, companyId: s.tenantId, customized: true }, include: { official: true } });
    if (!holiday?.official) return { ok: false, errorCode: "NOT_FOUND", error: "Holiday not found" };
    const { official } = holiday;
    if (await db.publicHoliday.findFirst({ where: { companyId: s.tenantId, date: official.date, id: { not: holidayId } }, select: { id: true } })) return { ok: false, errorCode: "DUPLICATE_DATE", error: "A holiday already exists on this date" };
    await db.publicHoliday.update({ where: { id: holidayId }, data: { date: official.date, name: official.name, nameAr: official.nameAr, estimated: official.estimated, paid: true, customized: false } });
    const oldYmd = ymdFromDayKey(holiday.date), ymd = ymdFromDayKey(official.date);
    await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "PUBLIC_HOLIDAY_UPDATED", entityType: "PublicHoliday", entityId: holidayId, beforeData: { date: oldYmd, paid: holiday.paid }, afterData: { date: ymd, paid: true, followsOfficial: true } });
    await recalculateHolidayDays(s.tenantId, [oldYmd, ymd]);
    revalidateWorkRules();
    return { ok: true };
  } catch (e) {
    console.error("[work-rules] followOfficialHolidayAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

/** One click: the official holidays the company lacks, from the platform's calendar (or the ready 2027 list while that is empty). */
export async function addEgyptHolidays2027Action(_prev: WorkRulesActionState, _formData: FormData): Promise<WorkRulesActionState> {
  try {
    const s = await requireSettingsManager();
    const official = await db.$transaction((tx) => giveOfficialHolidays(s.tenantId, tx), { timeout: 60_000 });
    if (official.total > 0) {
      await recalculateHolidayDays(s.tenantId, official.days);
      await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "PUBLIC_HOLIDAYS_PRESET_ADDED", entityType: "PublicHoliday", reason: `Official calendar: added ${official.added} of ${official.total}` });
      revalidateWorkRules();
      return { ok: true, added: official.added, skipped: official.total - official.added };
    }
    const presets = egyptHolidays2027();
    const result = await db.publicHoliday.createMany({
      data: presets.map((p) => ({
        companyId: s.tenantId,
        date: dayKeyFromYmd(p.ymd),
        name: p.name,
        nameAr: p.nameAr,
        paid: true,
        estimated: p.estimated,
      })),
      skipDuplicates: true,
    });
    await logTenantEvent({
      companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "PUBLIC_HOLIDAYS_PRESET_ADDED", entityType: "PublicHoliday",
      reason: `Egypt 2027: added ${result.count} of ${presets.length}`,
    });
    revalidateWorkRules();
    return { ok: true, added: result.count, skipped: presets.length - result.count };
  } catch (e) {
    console.error("[work-rules] addEgyptHolidays2027Action failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

/** Department setting: employees may clock in on a day off / holiday with no schedule. */
export async function setDepartmentRestDayClockAction(departmentId: string, allowed: boolean): Promise<WorkRulesActionState> {
  try {
    const s = await requireSettingsManager();
    const department = await db.department.findFirst({ where: { id: departmentId, companyId: s.tenantId }, select: { id: true, allowClockOnDaysOff: true } });
    if (!department) return { ok: false, errorCode: "NOT_FOUND", error: "Department not found" };
    await db.department.update({ where: { id: department.id }, data: { allowClockOnDaysOff: allowed } });
    await logTenantEvent({
      companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "DEPARTMENT_REST_DAY_CLOCK_UPDATED", entityType: "Department", entityId: department.id,
      beforeData: { allowClockOnDaysOff: department.allowClockOnDaysOff }, afterData: { allowClockOnDaysOff: allowed },
    });
    revalidatePath("/settings/work-rules");
    return { ok: true };
  } catch (e) {
    console.error("[work-rules] setDepartmentRestDayClockAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

const rate = z.coerce.number().min(1).max(5);
const PayRulesSchema = z.object({
  overtimeEnabled: z.boolean(),
  requireApprovalOvertime: z.boolean(),
  overtimeMinMinutes: z.coerce.number().int().min(0).max(240),
  dayOvertimeRate: rate,
  nightOvertimeRate: rate,
  restDayWorkRate: rate,
  restDayCompensation: z.enum(["NONE", "COMP_DAY"]),
  holidayWorkRate: rate,
  holidayCompensation: z.enum(["NONE", "COMP_DAY"]),
  overtimeRequestMode: z.enum(["OFF", "AUTO", "MANUAL"]),
  overtimeApproverLevel: z.enum(["DEPARTMENT", "BRANCH", "HR"]),
  overtimeApprovalSteps: z.coerce.number().int().min(1).max(2),
});

/** The company's overtime and holiday-work pay rules (used by payroll). */
/** The day payroll closes on. Runs already made keep their own days. */
export async function updatePayrollCloseDayAction(_prev: WorkRulesActionState, formData: FormData): Promise<WorkRulesActionState> {
  const s = await requireSettingsManager();
  const payrollCloseDay = Number(formData.get("payrollCloseDay"));
  if (formData.get("payrollCloseDay") === null || !isCloseDay(payrollCloseDay)) return { ok: false, errorCode: "INVALID_RULES" };
  const before = await db.companySettings.findUnique({ where: { companyId: s.tenantId }, select: { payrollCloseDay: true } });
  await db.companySettings.upsert({ where: { companyId: s.tenantId }, update: { payrollCloseDay }, create: { companyId: s.tenantId, payrollCloseDay } });
  await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "PAYROLL_CLOSE_DAY_UPDATED", entityType: "CompanySettings", beforeData: before, afterData: { payrollCloseDay } });
  revalidatePath("/settings/work-rules");
  return { ok: true };
}

/** Whether absences are recorded by themselves, and the weekly rest of staff with no fixed day. */
export async function updateAbsenceRulesAction(_prev: WorkRulesActionState, formData: FormData): Promise<WorkRulesActionState> {
  const s = await requireSettingsManager();
  const restDaysPerWeek = Number(formData.get("restDaysPerWeek"));
  if (![1, 2].includes(restDaysPerWeek)) return { ok: false, errorCode: "INVALID_RULES" };
  const before = await db.companySettings.findUnique({ where: { companyId: s.tenantId }, select: { autoAbsenceFrom: true, restDaysPerWeek: true } });
  // Turned on again: from today, never back over the days it was off.
  const autoAbsenceFrom = formData.get("autoAbsence") === "true" ? before?.autoAbsenceFrom ?? new Date() : null;
  await db.companySettings.upsert({ where: { companyId: s.tenantId }, update: { autoAbsenceFrom, restDaysPerWeek }, create: { companyId: s.tenantId, autoAbsenceFrom, restDaysPerWeek } });
  await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "ABSENCE_RULES_UPDATED", entityType: "CompanySettings", beforeData: before, afterData: { autoAbsenceFrom, restDaysPerWeek } });
  revalidatePath("/settings/work-rules");
  return { ok: true };
}

/** One phone per employee: off, on, or on with the website closed for clocking in. */
export async function updateDeviceLockAction(_prev: WorkRulesActionState, formData: FormData): Promise<WorkRulesActionState> {
  const s = await requireSettingsManager();
  const deviceLockMode = String(formData.get("deviceLockMode") ?? "");
  if (!(DEVICE_LOCK_MODES as readonly string[]).includes(deviceLockMode)) return { ok: false, errorCode: "INVALID_RULES" };
  const before = await db.companySettings.findUnique({ where: { companyId: s.tenantId }, select: { deviceLockMode: true } });
  await db.companySettings.upsert({ where: { companyId: s.tenantId }, update: { deviceLockMode }, create: { companyId: s.tenantId, deviceLockMode } });
  await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "DEVICE_LOCK_UPDATED", entityType: "CompanySettings", beforeData: before, afterData: { deviceLockMode } });
  revalidatePath("/settings/work-rules");
  return { ok: true };
}

export async function updateWorkPayRulesAction(_prev: WorkRulesActionState, formData: FormData): Promise<WorkRulesActionState> {
  try {
    const s = await requireSettingsManager();
    const parsed = PayRulesSchema.safeParse({
      overtimeEnabled: formData.get("overtimeEnabled") === "true",
      requireApprovalOvertime: formData.get("requireApprovalOvertime") === "true",
      overtimeMinMinutes: formData.get("overtimeMinMinutes"),
      dayOvertimeRate: formData.get("dayOvertimeRate"),
      nightOvertimeRate: formData.get("nightOvertimeRate"),
      restDayWorkRate: formData.get("restDayWorkRate"),
      restDayCompensation: formData.get("restDayCompensation"),
      holidayWorkRate: formData.get("holidayWorkRate"),
      holidayCompensation: formData.get("holidayCompensation"),
      overtimeRequestMode: formData.get("overtimeRequestMode") ?? "OFF",
      overtimeApproverLevel: formData.get("overtimeApproverLevel") ?? "BRANCH",
      overtimeApprovalSteps: formData.get("overtimeApprovalSteps") ?? 1,
    });
    if (!parsed.success) return { ok: false, errorCode: "INVALID_RULES", error: parsed.error.issues[0]?.message };
    const before = await db.companySettings.findUnique({ where: { companyId: s.tenantId } });
    // Requests apply from the moment they are switched on, never to shifts
    // that ended before (see src/lib/attendance/overtime-requests.ts).
    const data = { ...parsed.data, overtimeRequestsFrom: nextRequestsFrom({ before, after: parsed.data, now: new Date() }) };
    await db.companySettings.upsert({
      where: { companyId: s.tenantId },
      update: data,
      create: { companyId: s.tenantId, ...data },
    });
    const keys = Object.keys(data) as (keyof typeof data)[];
    await logTenantEvent({
      companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "WORK_PAY_RULES_UPDATED", entityType: "CompanySettings",
      beforeData: before ? Object.fromEntries(keys.map((k) => [k, before[k]])) : null,
      afterData: data,
    });
    revalidatePath("/settings/work-rules");
    revalidatePath("/settings");
    return { ok: true };
  } catch (e) {
    console.error("[work-rules] updateWorkPayRulesAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

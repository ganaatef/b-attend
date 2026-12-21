"use server";

/**
 * Company penalty / incentive rules. Switching a rule on (or editing an active
 * one) sets effectiveFrom to the next tenant day, so a rule never counts days
 * that happened before it was in force.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { EGYPT_TEMPLATE } from "@/lib/hr/attendance-rules";
import { addDaysYmd, dayKeyFromYmd, tenantYmd } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

export type RulesActionState = { ok: boolean; error?: string; errorCode?: string };

async function requireRulesManager() {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) throw new Error("UNAUTHENTICATED");
  const decision = await evaluatePermission({ companyId: s.tenantId, userId: s.sub, legacyRole: s.role, permission: "company.settings.manage" });
  if (!decision.allowed) throw new Error("PERMISSION_DENIED:company.settings.manage");
  return { ...s, tenantId: s.tenantId };
}

async function nextDayKey(companyId: string) {
  const timeZone = await getCompanyTimeZone(companyId);
  return dayKeyFromYmd(addDaysYmd(tenantYmd(new Date(), timeZone), 1));
}

const optionalInt = z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.coerce.number().int().min(0).max(100000).nullable());

const RuleSchema = z
  .object({
    kind: z.enum(["PENALTY", "INCENTIVE"]),
    trigger: z.enum(["LATE", "EARLY_LEAVE", "ABSENT", "MISSING_CLOCK_OUT", "PERFECT_ATTENDANCE"]),
    minMinutes: z.coerce.number().int().min(0).max(1440),
    maxMinutes: optionalInt,
    fromOccurrence: z.coerce.number().int().min(1).max(31),
    toOccurrence: optionalInt,
    amountType: z.enum(["DAY_FRACTION", "FIXED"]),
    value: z.coerce.number().min(0).max(1_000_000),
  })
  .refine((r) => (r.kind === "INCENTIVE") === (r.trigger === "PERFECT_ATTENDANCE"), { message: "KIND_TRIGGER" })
  .refine((r) => r.maxMinutes === null || r.maxMinutes >= r.minMinutes, { message: "MAX_BELOW_MIN" })
  .refine((r) => r.toOccurrence === null || r.toOccurrence >= r.fromOccurrence, { message: "TO_BELOW_FROM" })
  .refine((r) => r.amountType !== "DAY_FRACTION" || r.value <= 5, { message: "FRACTION_TOO_BIG" });

function revalidate() {
  revalidatePath("/settings/attendance-rules");
}

export async function createAttendanceRuleAction(_prev: RulesActionState, formData: FormData): Promise<RulesActionState> {
  try {
    const s = await requireRulesManager();
    const parsed = RuleSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { ok: false, errorCode: parsed.error.issues[0]?.message ?? "INVALID" };
    const rule = await db.attendanceRule.create({ data: { companyId: s.tenantId, ...parsed.data, active: false, createdById: s.sub } });
    await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "ATTENDANCE_RULE_CREATED", entityType: "AttendanceRule", entityId: rule.id, afterData: parsed.data });
    revalidate();
    return { ok: true };
  } catch (error) {
    console.error("[attendance-rules] create failed:", error);
    return { ok: false, errorCode: "UNEXPECTED" };
  }
}

export async function toggleAttendanceRuleAction(ruleId: string, active: boolean): Promise<RulesActionState> {
  try {
    const s = await requireRulesManager();
    const rule = await db.attendanceRule.findFirst({ where: { id: ruleId, companyId: s.tenantId } });
    if (!rule) return { ok: false, errorCode: "NOT_FOUND" };
    const effectiveFrom = active ? (rule.active && rule.effectiveFrom ? rule.effectiveFrom : await nextDayKey(s.tenantId)) : rule.effectiveFrom;
    await db.attendanceRule.update({ where: { id: rule.id }, data: { active, effectiveFrom } });
    await logTenantEvent({
      companyId: s.tenantId, actorId: s.sub, actorEmail: s.email,
      action: active ? "ATTENDANCE_RULE_ENABLED" : "ATTENDANCE_RULE_DISABLED",
      entityType: "AttendanceRule", entityId: rule.id, afterData: { active, effectiveFrom },
    });
    revalidate();
    return { ok: true };
  } catch (error) {
    console.error("[attendance-rules] toggle failed:", error);
    return { ok: false, errorCode: "UNEXPECTED" };
  }
}

export async function deleteAttendanceRuleAction(ruleId: string): Promise<RulesActionState> {
  try {
    const s = await requireRulesManager();
    const rule = await db.attendanceRule.findFirst({ where: { id: ruleId, companyId: s.tenantId } });
    if (!rule) return { ok: false, errorCode: "NOT_FOUND" };
    await db.attendanceRule.delete({ where: { id: rule.id } });
    await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "ATTENDANCE_RULE_DELETED", entityType: "AttendanceRule", entityId: rule.id, beforeData: rule });
    revalidate();
    return { ok: true };
  } catch (error) {
    console.error("[attendance-rules] delete failed:", error);
    return { ok: false, errorCode: "UNEXPECTED" };
  }
}

/** Adds the common Egyptian starting set, switched off, for HR to review. */
export async function addEgyptTemplateAction(): Promise<RulesActionState> {
  try {
    const s = await requireRulesManager();
    const existing = await db.attendanceRule.count({ where: { companyId: s.tenantId } });
    if (existing > 0) return { ok: false, errorCode: "ALREADY_HAS_RULES" };
    await db.attendanceRule.createMany({ data: EGYPT_TEMPLATE.map((rule) => ({ ...rule, companyId: s.tenantId, active: false, createdById: s.sub })) });
    await logTenantEvent({ companyId: s.tenantId, actorId: s.sub, actorEmail: s.email, action: "ATTENDANCE_RULE_TEMPLATE_ADDED", entityType: "AttendanceRule", afterData: { count: EGYPT_TEMPLATE.length } });
    revalidate();
    return { ok: true };
  } catch (error) {
    console.error("[attendance-rules] template failed:", error);
    return { ok: false, errorCode: "UNEXPECTED" };
  }
}

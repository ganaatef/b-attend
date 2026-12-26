"use server";

/**
 * Salary advance (سلفة) actions for HR: approve, reject, cancel, and record
 * an advance on an employee's behalf. Deciding on money that comes out of
 * payroll uses the payroll management permission (payroll.manage).
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { HR_PERMISSION_IAM_MAP } from "@/lib/hr/permissions";
import { defaultDeductMonth, parseDeductMonth } from "@/lib/hr/salary-advance-rules";
import { PAYROLL_BUSY_MESSAGE } from "@/lib/hr/payroll-guard";
import { ADVANCE_ERROR_MESSAGES, ADVANCE_MONTH_CLOSED_MESSAGE, ADVANCE_MONTH_REQUIRED_MESSAGE, cancelSalaryAdvance, createSalaryAdvance, decideSalaryAdvance } from "@/lib/hr/salary-advances";
import { tenantToday } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";

export type AdvanceFormState = { ok: boolean; error: string };

const UNEXPECTED = "An unexpected error occurred. Please try again.";

type HrContext = { tenantId: string; userId: string; email: string; role: string };

/** The signed-in HR user, when they may manage payroll for this employee and the plan has advances. */
async function requireAdvanceManager(employee?: { branchId: string | null; departmentId: string | null; userId: string | null }): Promise<HrContext | string> {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId || !s.sub) return "Permission denied";
  const decision = await evaluatePermission({
    companyId: s.tenantId,
    userId: s.sub,
    legacyRole: s.role,
    permission: HR_PERMISSION_IAM_MAP.MANAGE_PAYROLL,
    scope: employee ? { branchId: employee.branchId, departmentId: employee.departmentId, targetUserId: employee.userId } : {},
  });
  if (!decision.allowed) return "Permission denied";
  const feature = await canUseHrFeature(s.tenantId, "hr_advances");
  if (!feature.allowed) return "Salary advances are not included in your current plan";
  return { tenantId: s.tenantId, userId: s.sub, email: s.email, role: s.role };
}

/** Only the company owner may approve their own advance. */
function isOwnAdvance(ctx: HrContext, employee: { userId: string | null }): boolean {
  return ctx.role !== "COMPANY_OWNER" && employee.userId !== null && employee.userId === ctx.userId;
}

async function loadAdvance(advanceId: string) {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) return null;
  return db.salaryAdvance.findFirst({
    where: { id: advanceId, companyId: s.tenantId },
    include: { employee: { select: { branchId: true, departmentId: true, userId: true } } },
  });
}

async function nextMonthKey(tenantId: string): Promise<Date> {
  return defaultDeductMonth(tenantToday(await getCompanyTimeZone(tenantId)).ymd);
}

function revalidateAdvance(employeeId: string) {
  revalidatePath("/hr/advances");
  revalidatePath(`/employees/${employeeId}`);
}

export async function approveSalaryAdvanceAction(advanceId: string, _prev: AdvanceFormState, formData: FormData): Promise<AdvanceFormState> {
  try {
    const advance = await loadAdvance(advanceId);
    if (!advance) return { ok: false, error: "Salary advance not found" };
    const ctx = await requireAdvanceManager(advance.employee);
    if (typeof ctx === "string") return { ok: false, error: ctx };
    if (isOwnAdvance(ctx, advance.employee)) return { ok: false, error: "You cannot approve your own advance" };

    const monthInput = formData.get("deductMonth");
    const deductMonth = monthInput ? parseDeductMonth(monthInput) : await nextMonthKey(ctx.tenantId);
    if (!deductMonth) return { ok: false, error: "Choose the payroll month to deduct it in" };
    const note = (formData.get("decisionNote") as string | null) ?? null;

    const decided = await decideSalaryAdvance({
      companyId: ctx.tenantId, advanceId, decision: "APPROVED", decidedById: ctx.userId, decisionNote: note, deductMonth,
    });
    if (!decided) return { ok: false, error: "Request is not pending" };

    await logTenantEvent({
      companyId: ctx.tenantId, actorId: ctx.userId, actorEmail: ctx.email,
      action: "SALARY_ADVANCE_APPROVED", entityType: "SalaryAdvance", entityId: advanceId,
      reason: `${advance.amount} ${advance.currency}, deduct ${deductMonth.toISOString().slice(0, 7)}`,
    });
    revalidateAdvance(advance.employeeId);
    return { ok: true, error: "" };
  } catch (e) {
    if (e instanceof Error && [PAYROLL_BUSY_MESSAGE, ADVANCE_MONTH_CLOSED_MESSAGE, ADVANCE_MONTH_REQUIRED_MESSAGE].includes(e.message)) return { ok: false, error: e.message };
    console.error("[advances] approveSalaryAdvanceAction failed:", e);
    return { ok: false, error: UNEXPECTED };
  }
}

export async function rejectSalaryAdvanceAction(advanceId: string, _prev: AdvanceFormState, formData: FormData): Promise<AdvanceFormState> {
  try {
    const advance = await loadAdvance(advanceId);
    if (!advance) return { ok: false, error: "Salary advance not found" };
    const ctx = await requireAdvanceManager(advance.employee);
    if (typeof ctx === "string") return { ok: false, error: ctx };
    const note = (formData.get("decisionNote") as string | null) ?? null;

    const decided = await decideSalaryAdvance({ companyId: ctx.tenantId, advanceId, decision: "REJECTED", decidedById: ctx.userId, decisionNote: note });
    if (!decided) return { ok: false, error: "Request is not pending" };

    await logTenantEvent({
      companyId: ctx.tenantId, actorId: ctx.userId, actorEmail: ctx.email,
      action: "SALARY_ADVANCE_REJECTED", entityType: "SalaryAdvance", entityId: advanceId,
      reason: note?.trim() || `${advance.amount} ${advance.currency}`,
    });
    revalidateAdvance(advance.employeeId);
    return { ok: true, error: "" };
  } catch (e) {
    if (e instanceof Error && [PAYROLL_BUSY_MESSAGE, ADVANCE_MONTH_CLOSED_MESSAGE, ADVANCE_MONTH_REQUIRED_MESSAGE].includes(e.message)) return { ok: false, error: e.message };
    console.error("[advances] rejectSalaryAdvanceAction failed:", e);
    return { ok: false, error: UNEXPECTED };
  }
}

export async function cancelSalaryAdvanceAction(advanceId: string, _prev: AdvanceFormState, formData: FormData): Promise<AdvanceFormState> {
  try {
    const advance = await loadAdvance(advanceId);
    if (!advance) return { ok: false, error: "Salary advance not found" };
    const ctx = await requireAdvanceManager(advance.employee);
    if (typeof ctx === "string") return { ok: false, error: ctx };
    const note = (formData.get("decisionNote") as string | null) ?? null;

    const cancelled = await cancelSalaryAdvance({ companyId: ctx.tenantId, advanceId, decidedById: ctx.userId, decisionNote: note });
    if (!cancelled) return { ok: false, error: "Only advances not yet deducted can be cancelled" };

    await logTenantEvent({
      companyId: ctx.tenantId, actorId: ctx.userId, actorEmail: ctx.email,
      action: "SALARY_ADVANCE_CANCELLED", entityType: "SalaryAdvance", entityId: advanceId,
      reason: note?.trim() || `${advance.amount} ${advance.currency}`,
    });
    revalidateAdvance(advance.employeeId);
    return { ok: true, error: "" };
  } catch (e) {
    if (e instanceof Error && [PAYROLL_BUSY_MESSAGE, ADVANCE_MONTH_CLOSED_MESSAGE, ADVANCE_MONTH_REQUIRED_MESSAGE].includes(e.message)) return { ok: false, error: e.message };
    console.error("[advances] cancelSalaryAdvanceAction failed:", e);
    return { ok: false, error: UNEXPECTED };
  }
}

const RecordAdvanceSchema = z.object({
  employeeId: z.string().min(1, "Employee is required"),
  amount: z.coerce.number().int("Enter a whole amount").positive("Enter an advance amount above zero"),
  reason: z.string().trim().max(500).optional(),
  deductMonth: z.string().optional(),
});

/** HR records an advance already handed to an employee: it is approved at once. */
export async function recordSalaryAdvanceAction(_prev: AdvanceFormState, formData: FormData): Promise<AdvanceFormState> {
  try {
    const parsed = RecordAdvanceSchema.safeParse({
      employeeId: formData.get("employeeId"),
      amount: formData.get("amount"),
      reason: formData.get("reason") || undefined,
      deductMonth: formData.get("deductMonth") || undefined,
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? UNEXPECTED };

    const s = await getSession();
    if (!s || s.kind !== "tenant" || !s.tenantId) return { ok: false, error: "Permission denied" };
    const employee = await db.employee.findFirst({
      where: { id: parsed.data.employeeId, companyId: s.tenantId, deletedAt: null },
      select: { id: true, branchId: true, departmentId: true, userId: true },
    });
    if (!employee) return { ok: false, error: "Employee not found" };
    const ctx = await requireAdvanceManager(employee);
    if (typeof ctx === "string") return { ok: false, error: ctx };

    const deductMonth = parsed.data.deductMonth ? parseDeductMonth(parsed.data.deductMonth) : await nextMonthKey(ctx.tenantId);
    if (!deductMonth) return { ok: false, error: "Choose the payroll month to deduct it in" };

    const result = await createSalaryAdvance({
      companyId: ctx.tenantId,
      employeeId: employee.id,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
      requestedById: ctx.userId,
      approved: { decidedById: ctx.userId, deductMonth },
    });
    if (!result.ok) return { ok: false, error: ADVANCE_ERROR_MESSAGES[result.code] };

    await logTenantEvent({
      companyId: ctx.tenantId, actorId: ctx.userId, actorEmail: ctx.email,
      action: "SALARY_ADVANCE_RECORDED", entityType: "SalaryAdvance", entityId: result.advance.id,
      reason: `${result.advance.amount} ${result.advance.currency}, deduct ${deductMonth.toISOString().slice(0, 7)}`,
    });
    revalidateAdvance(employee.id);
    return { ok: true, error: "" };
  } catch (e) {
    if (e instanceof Error && [PAYROLL_BUSY_MESSAGE, ADVANCE_MONTH_CLOSED_MESSAGE, ADVANCE_MONTH_REQUIRED_MESSAGE].includes(e.message)) return { ok: false, error: e.message };
    console.error("[advances] recordSalaryAdvanceAction failed:", e);
    return { ok: false, error: UNEXPECTED };
  }
}

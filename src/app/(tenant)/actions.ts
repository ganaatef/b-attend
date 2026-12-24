"use server";

/**
 * TeamLano tenant entity Server Actions — Phase 3.
 * Branches, departments, employees, shift policies, schedules (single + bulk).
 * All actions enforce tenant session + companyId scoping.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { divisionForEmployee } from "@/lib/org/divisions";
import { getSession } from "@/lib/auth/session";
import { setDirectManager } from "@/lib/org/reporting";
import { evaluatePermission, requirePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { hashPassword } from "@/lib/auth/password";
import {
  EmployeeCodeRangeFullError,
  allocateEmployeeCode,
  departmentRangeSelect,
  isUniqueViolation,
  readDepartmentCodeForm,
} from "@/lib/employee-codes-server";
import { employeeCap } from "@/lib/billing/seat-pricing";
import { DEFAULT_WEEKEND_DAYS, WEEKDAY_NUMBERS, parseWeekendDays, serializeWeekendDays } from "@/lib/weekdays";
import { parseWorkPatternForm } from "@/lib/attendance/work-pattern-form";

async function requireTenant() {
  const s = await getSession();
  if (!s || s.kind !== "tenant" || !s.tenantId) throw new Error("FORBIDDEN");
  return { ...s, tenantId: s.tenantId };
}

// ─────────────────────────────────────────────
// Onboarding
// ─────────────────────────────────────────────

const OnboardingStep1Schema = z.object({
  industry: z.string().optional(),
  timezone: z.string().default("Africa/Cairo"),
  currency: z.string().default("EGP"),
  defaultLanguage: z.string().default("en"),
});

export async function onboardingStep1Action(prev: any, formData: FormData) {
  try {
    const { session: s } = await requirePermission("company.settings.manage");
    const parsed = OnboardingStep1Schema.safeParse({
      industry: formData.get("industry") || undefined,
      timezone: formData.get("timezone"),
      currency: formData.get("currency"),
      defaultLanguage: formData.get("defaultLanguage"),
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const d = parsed.data;
    await db.companySettings.upsert({
      where: { companyId: s.tenantId! },
      update: { industry: d.industry, timezone: d.timezone, currency: d.currency, defaultLanguage: d.defaultLanguage },
      create: { companyId: s.tenantId!, industry: d.industry, timezone: d.timezone, currency: d.currency, defaultLanguage: d.defaultLanguage },
    });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "SETTINGS_UPDATED", entityType: "CompanySettings", reason: "Onboarding step 1" });
    revalidatePath("/onboarding");
    return { ok: true };
  } catch (e) {
    console.error("[actions] onboardingStep1Action failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

const companyMaxShiftMinutes = async (companyId: string) => (await db.companySettings.findUnique({ where: { companyId }, select: { maxShiftMinutes: true } }))?.maxShiftMinutes ?? 960;
const dailyHoursError = (maxMinutes: number) => `Daily working hours must be between 30 minutes and ${Math.round(maxMinutes / 60)} hours`;

const OnboardingStep2Schema = z.object({
  name: z.string({ error: "Branch name is required" }).trim().min(1, "Branch name is required"),
  code: z.string({ error: "Branch code is required" }).trim().min(1, "Branch code is required"),
  address: z.string().optional(),
  city: z.string().optional(),
  area: z.string().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  geofenceRadius: z.coerce.number().int().min(50).max(2000).default(150),
});

export async function onboardingCreateBranchAction(prev: any, formData: FormData) {
  try {
    const { session: s } = await requirePermission("branches.manage");
    const parsed = OnboardingStep2Schema.safeParse({
      name: formData.get("name"),
      code: formData.get("code"),
      address: formData.get("address") || undefined,
      city: formData.get("city") || undefined,
      area: formData.get("area") || undefined,
      latitude: formData.get("latitude") || undefined,
      longitude: formData.get("longitude") || undefined,
      geofenceRadius: formData.get("geofenceRadius"),
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const d = parsed.data;
    // Plan limit check
    const tenant = await db.tenant.findUnique({ where: { id: s.tenantId! }, include: { subscription: { include: { plan: true } } } });
    if (tenant?.subscription?.plan) {
      const count = await db.branch.count({ where: { companyId: s.tenantId!, deletedAt: null } });
      if (count >= tenant.subscription.plan.maxBranches) {
        return { ok: false, error: `Plan limit reached (${tenant.subscription.plan.maxBranches} branches). Upgrade to add more.` };
      }
    }
    const branch = await db.branch.create({ data: { companyId: s.tenantId!, ...d, status: "ACTIVE" } });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "BRANCH_CREATED", entityType: "Branch", entityId: branch.id, afterData: d });
    revalidatePath("/onboarding");
    revalidatePath("/branches");
    return { ok: true };
  } catch (e) {
    if (isUniqueViolation(e)) return { ok: false, error: "Branch code already exists" };
    console.error("[actions] onboardingCreateBranchAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

const OnboardingStep3Schema = z.object({
  names: z.string({ error: "Enter at least one department" }).trim().min(1, "Enter at least one department"), // comma-separated
});

export async function onboardingCreateDepartmentsAction(prev: any, formData: FormData) {
  try {
    const { session: s } = await requirePermission("departments.manage");
    const parsed = OnboardingStep3Schema.safeParse({ names: formData.get("names") });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const names = parsed.data.names.split(/[,،\n]/).map((n) => n.trim()).filter(Boolean);
    let count = 0;
    for (const name of names) {
      const existing = await db.department.findFirst({ where: { companyId: s.tenantId!, name } });
      if (!existing) {
        await db.department.create({ data: { companyId: s.tenantId!, name, code: name.slice(0, 3).toUpperCase() } });
        count++;
      }
    }
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "DEPARTMENT_CREATED", reason: `Created ${count} departments` });
    revalidatePath("/onboarding");
    revalidatePath("/departments");
    return { ok: true };
  } catch (e) {
    console.error("[actions] onboardingCreateDepartmentsAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

const OnboardingStep4Schema = z.object({
  name: z.string({ error: "Policy name is required" }).trim().min(1, "Policy name is required"),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  breakMinutes: z.coerce.number().int().min(0).default(0),
  lateGraceMinutes: z.coerce.number().int().min(0).default(10),
  earlyLeaveGraceMinutes: z.coerce.number().int().min(0).default(0),
  overtimeStartsAfterMinutes: z.coerce.number().int().min(0).default(480),
});

export async function onboardingCreatePolicyAction(prev: any, formData: FormData) {
  try {
    const { session: s } = await requirePermission("shift_policies.manage");
    const parsed = OnboardingStep4Schema.safeParse({
      name: formData.get("name"),
      startTime: formData.get("startTime"),
      endTime: formData.get("endTime"),
      breakMinutes: formData.get("breakMinutes"),
      lateGraceMinutes: formData.get("lateGraceMinutes"),
      earlyLeaveGraceMinutes: formData.get("earlyLeaveGraceMinutes"),
      overtimeStartsAfterMinutes: formData.get("overtimeStartsAfterMinutes"),
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const d = parsed.data;
    const policy = await db.shiftPolicy.create({ data: { companyId: s.tenantId!, ...d, weekendDays: DEFAULT_WEEKEND_DAYS, requiresOvertimeApproval: true, allowsMobileClockIn: true, allowsKioskClockIn: true, allowNoScheduleClockIn: false, status: "ACTIVE" } });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "SHIFT_POLICY_CREATED", entityType: "ShiftPolicy", entityId: policy.id });
    revalidatePath("/onboarding");
    revalidatePath("/policies");
    return { ok: true };
  } catch (e) {
    console.error("[actions] onboardingCreatePolicyAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

// ─────────────────────────────────────────────
// Branches CRUD
// ─────────────────────────────────────────────

const BranchSchema = z.object({
  name: z.string({ error: "Branch name is required" }).trim().min(1, "Branch name is required"),
  code: z.string({ error: "Branch code is required" }).trim().min(1, "Branch code is required"),
  address: z.string().optional(),
  city: z.string().optional(),
  area: z.string().optional(),
  latitude: z.coerce.number().optional(),
  longitude: z.coerce.number().optional(),
  geofenceRadius: z.coerce.number().int().min(50).max(2000).default(150),
});

export async function createBranchAction(prev: any, formData: FormData) {
  try {
    const { session: s } = await requirePermission("branches.manage");
    const parsed = BranchSchema.safeParse({
      name: formData.get("name"), code: formData.get("code"),
      address: formData.get("address") || undefined, city: formData.get("city") || undefined, area: formData.get("area") || undefined,
      latitude: formData.get("latitude") || undefined, longitude: formData.get("longitude") || undefined,
      geofenceRadius: formData.get("geofenceRadius"),
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const d = parsed.data;
    const tenant = await db.tenant.findUnique({ where: { id: s.tenantId! }, include: { subscription: { include: { plan: true } } } });
    if (tenant?.subscription?.plan) {
      const count = await db.branch.count({ where: { companyId: s.tenantId!, deletedAt: null } });
      if (count >= tenant.subscription.plan.maxBranches) return { ok: false, error: `Plan limit reached (${tenant.subscription.plan.maxBranches} branches).` };
    }
    const branch = await db.branch.create({ data: { companyId: s.tenantId!, ...d, status: "ACTIVE" } });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "BRANCH_CREATED", entityType: "Branch", entityId: branch.id });
    revalidatePath("/branches");
    return { ok: true };
  } catch (e) {
    if (isUniqueViolation(e)) return { ok: false, error: "Branch code already exists" };
    console.error("[actions] createBranchAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

export async function updateBranchAction(branchId: string, data: Record<string, any>) {
  try {
    const { session: s } = await requirePermission("branches.manage", { branchId });
    const branch = await db.branch.findFirst({ where: { id: branchId, companyId: s.tenantId! } });
    if (!branch) return { ok: false, error: "Branch not found" };
    const allowed = ["name", "code", "address", "city", "area", "latitude", "longitude", "geofenceRadius", "status"];
    const safeData: Record<string, any> = {};
    for (const key of allowed) {
      if (key in data) safeData[key] = data[key];
    }
    await db.branch.update({ where: { id: branchId, companyId: s.tenantId! }, data: safeData });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "BRANCH_EDITED", entityType: "Branch", entityId: branchId });
    revalidatePath("/branches");
    revalidatePath(`/branches/${branchId}`);
    return { ok: true };
  } catch (e) {
    console.error("[actions] updateBranchAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

const BranchDetailsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().max(32).optional(),
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(120).optional(),
  area: z.string().trim().max(120).optional(),
});

export type BranchDetailsState = { ok: boolean; errorCode?: "NAME_REQUIRED" | "CODE_TAKEN" | "NOT_FOUND" | "FORBIDDEN" | "FAILED" };

/** Edits a branch's name, code and address from the branch page. */
export async function updateBranchDetailsAction(prev: BranchDetailsState, formData: FormData): Promise<BranchDetailsState> {
  try {
    const branchId = String(formData.get("branchId") ?? "");
    if (!branchId) return { ok: false, errorCode: "NOT_FOUND" };
    const { session: s } = await requirePermission("branches.manage", { branchId });
    const parsed = BranchDetailsSchema.safeParse({
      name: formData.get("name") ?? "",
      code: formData.get("code") || undefined,
      address: formData.get("address") || undefined,
      city: formData.get("city") || undefined,
      area: formData.get("area") || undefined,
    });
    if (!parsed.success) return { ok: false, errorCode: "NAME_REQUIRED" };
    const branch = await db.branch.findFirst({ where: { id: branchId, companyId: s.tenantId!, deletedAt: null } });
    if (!branch) return { ok: false, errorCode: "NOT_FOUND" };
    const data = {
      name: parsed.data.name,
      code: parsed.data.code || null,
      address: parsed.data.address || null,
      city: parsed.data.city || null,
      area: parsed.data.area || null,
    };
    try {
      await db.branch.update({ where: { id: branchId, companyId: s.tenantId! }, data });
    } catch (e) {
      if (isUniqueViolation(e)) return { ok: false, errorCode: "CODE_TAKEN" };
      throw e;
    }
    await logTenantEvent({
      companyId: s.tenantId!,
      actorId: s.sub,
      actorEmail: s.email,
      action: "BRANCH_EDITED",
      entityType: "Branch",
      entityId: branchId,
      beforeData: { name: branch.name, code: branch.code, address: branch.address, city: branch.city, area: branch.area },
      afterData: data,
    });
    revalidatePath("/branches");
    revalidatePath(`/branches/${branchId}`);
    return { ok: true };
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("PERMISSION_DENIED")) return { ok: false, errorCode: "FORBIDDEN" };
    console.error("[actions] updateBranchDetailsAction failed:", e);
    return { ok: false, errorCode: "FAILED" };
  }
}

const BranchLocationSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  geofenceRadius: z.coerce.number().int().min(50).max(2000).default(150),
});

export async function updateBranchLocationAction(
  prev: { ok: boolean; error?: string },
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const branchId = String(formData.get("branchId") ?? "");
    if (!branchId) return { ok: false, error: "Branch not found" };
    const { session: s } = await requirePermission("branches.manage", { branchId });
    const parsed = BranchLocationSchema.safeParse({
      latitude: formData.get("latitude") || undefined,
      longitude: formData.get("longitude") || undefined,
      geofenceRadius: formData.get("geofenceRadius") || undefined,
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const branch = await db.branch.findFirst({ where: { id: branchId, companyId: s.tenantId!, deletedAt: null } });
    if (!branch) return { ok: false, error: "Branch not found" };
    await db.branch.update({ where: { id: branchId, companyId: s.tenantId! }, data: parsed.data });
    await logTenantEvent({
      companyId: s.tenantId!,
      actorId: s.sub,
      actorEmail: s.email,
      action: "BRANCH_EDITED",
      entityType: "Branch",
      entityId: branchId,
      beforeData: { latitude: branch.latitude, longitude: branch.longitude, geofenceRadius: branch.geofenceRadius },
      afterData: parsed.data,
    });
    revalidatePath("/branches");
    revalidatePath(`/branches/${branchId}`);
    return { ok: true };
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("PERMISSION_DENIED")) return { ok: false, error: "You do not have permission to edit this branch." };
    console.error("[actions] updateBranchLocationAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

export async function deleteBranchAction(branchId: string) {
  try {
    const { session: s } = await requirePermission("branches.manage", { branchId });
    const branch = await db.branch.findFirst({ where: { id: branchId, companyId: s.tenantId! } });
    if (!branch) return { ok: false, error: "Branch not found" };
    await db.branch.update({ where: { id: branchId }, data: { deletedAt: new Date(), status: "ARCHIVED" } });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "BRANCH_EDITED", entityType: "Branch", entityId: branchId, reason: "Archived" });
    revalidatePath("/branches");
    return { ok: true };
  } catch (e) {
    console.error("[actions] deleteBranchAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

// ─────────────────────────────────────────────
// Departments CRUD
// ─────────────────────────────────────────────

export async function createDepartmentAction(prev: any, formData: FormData) {
  try {
    const { session: s } = await requirePermission("departments.manage");
    const name = String(formData.get("name") ?? "").trim();
    if (!name) return { ok: false, error: "Name is required" };
    const existing = await db.department.findFirst({ where: { companyId: s.tenantId!, name } });
    if (existing) return { ok: false, error: "Department already exists" };
    const codes = await readDepartmentCodeForm(s.tenantId!, formData, null);
    if (!codes.ok) return codes;
    const dept = await db.department.create({ data: { companyId: s.tenantId!, name, ...codes.data } });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "DEPARTMENT_CREATED", entityType: "Department", entityId: dept.id });
    revalidatePath("/departments");
    revalidatePath("/hr/departments");
    return { ok: true };
  } catch (e) {
    console.error("[actions] createDepartmentAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

/** Sets a department's code prefix and employee number range. */
export async function updateDepartmentCodesAction(departmentId: string, prev: any, formData: FormData) {
  try {
    const { session: s } = await requirePermission("departments.manage", { departmentId });
    const dept = await db.department.findFirst({ where: { id: departmentId, companyId: s.tenantId! }, select: departmentRangeSelect });
    if (!dept) return { ok: false, error: "Department not found" };
    const codes = await readDepartmentCodeForm(s.tenantId!, formData, dept);
    if (!codes.ok) return codes;
    await db.department.updateMany({ where: { id: departmentId, companyId: s.tenantId! }, data: codes.data });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "DEPARTMENT_UPDATED", entityType: "Department", entityId: departmentId, reason: "Employee code numbering", beforeData: dept, afterData: codes.data });
    revalidatePath("/departments");
    revalidatePath("/hr/departments");
    return { ok: true };
  } catch (e) {
    console.error("[actions] updateDepartmentCodesAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

export async function deleteDepartmentAction(departmentId: string) {
  try {
    const { session: s } = await requirePermission("departments.manage", { departmentId });
    await db.department.deleteMany({ where: { id: departmentId, companyId: s.tenantId! } });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "DEPARTMENT_DELETED", entityType: "Department", entityId: departmentId });
    revalidatePath("/departments");
    return { ok: true };
  } catch (e) {
    console.error("[actions] deleteDepartmentAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

// ─────────────────────────────────────────────
// Employees CRUD
// ─────────────────────────────────────────────

const EmployeeSchema = z.object({
  // Optional: when the department has a number range, an empty code (or the
  // untouched suggestion) means "allocate the next code of the department".
  employeeCode: z.string().trim().max(64).optional(),
  autoCode: z.string().trim().max(64).optional(),
  fullName: z.string({ error: "Employee name is required" }).trim().min(2, "Employee name is required"),
  phone: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  jobTitle: z.string().optional(),
  branchId: z.string({ error: "Choose the branch" }).min(1, "Choose the branch"),
  departmentId: z.string().optional(),
  employmentType: z.enum(["FULL_TIME", "PART_TIME", "DAILY_WORKER", "TEMPORARY", "CONTRACTOR"]).default("FULL_TIME"),
  defaultShiftPolicyId: z.string().optional(),
  pinCode: z.string().optional(),
});

export type CreateEmployeeState = {
  ok: boolean;
  error?: string;
  errorCode?: "CODE_REQUIRED" | "CODE_TAKEN" | "CODE_RANGE_FULL";
  employeeCode?: string;
};

export async function createEmployeeAction(prev: any, formData: FormData): Promise<CreateEmployeeState> {
  try {
    const parsed = EmployeeSchema.safeParse({
      employeeCode: formData.get("employeeCode") || undefined,
      autoCode: formData.get("autoCode") || undefined,
      fullName: formData.get("fullName"),
      phone: formData.get("phone") || undefined,
      email: formData.get("email") || "",
      jobTitle: formData.get("jobTitle") || undefined,
      branchId: formData.get("branchId"),
      departmentId: formData.get("departmentId") || undefined,
      employmentType: formData.get("employmentType"),
      defaultShiftPolicyId: formData.get("defaultShiftPolicyId") || undefined,
      pinCode: formData.get("pinCode") || undefined,
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const d = parsed.data;
    const { session: s } = await requirePermission("employees.create", {
      branchId: d.branchId,
      departmentId: d.departmentId || null,
    });
    const companyId = s.tenantId!;
    const maxShift = await companyMaxShiftMinutes(companyId);
    const pattern = parseWorkPatternForm(formData, maxShift);
    if (!pattern.ok) return { ok: false, error: dailyHoursError(maxShift) };
    const startInput = String(formData.get("startDate") ?? "").trim();
    if (!startInput) return { ok: false, error: "Hire date is required" };
    if (!isYmd(startInput) || startInput < "1950-01-01" || startInput > "2100-01-01") return { ok: false, error: "Hire date is not a valid date" };
    // Plan limit
    const tenant = await db.tenant.findUnique({ where: { id: companyId }, include: { subscription: { include: { plan: true } } } });
    if (tenant?.subscription?.plan) {
      // Paid seats replace the plan's employee limit for per-employee subscriptions.
      const cap = employeeCap(tenant.subscription, tenant.subscription.plan);
      const count = await db.employee.count({ where: { companyId, deletedAt: null, status: { not: "LEFT" } } });
      if (count >= cap) {
        return {
          ok: false,
          error: tenant.subscription.seats !== null
            ? `Seat limit reached (${cap} paid employees). The company owner can add seats from Billing.`
            : `Plan limit reached (${cap} employees).`,
        };
      }
    }
    // Validate branch belongs to tenant
    const branch = await db.branch.findFirst({ where: { id: d.branchId, companyId, deletedAt: null } });
    if (!branch) return { ok: false, error: "Branch not found or does not belong to your company" };
    // Validate department if provided
    const dept = d.departmentId
      ? await db.department.findFirst({ where: { id: d.departmentId, companyId }, select: { id: true, employeeCodeStart: true } })
      : null;
    if (d.departmentId && !dept) return { ok: false, error: "Department not found or does not belong to your company" };
    // Validate shift policy if provided
    if (d.defaultShiftPolicyId) {
      const policy = await db.shiftPolicy.findFirst({ where: { id: d.defaultShiftPolicyId, companyId } });
      if (!policy) return { ok: false, error: "Shift policy not found or does not belong to your company" };
    }

    // Employee code: typed by hand, or allocated from the department's range
    // when the department has one and the field was left empty or untouched.
    const typedCode = d.employeeCode ?? "";
    const useDepartmentNumbering = !!dept && dept.employeeCodeStart !== null
      && (typedCode === "" || typedCode === (d.autoCode ?? ""));
    if (!useDepartmentNumbering) {
      if (!typedCode) return { ok: false, errorCode: "CODE_REQUIRED", error: "Employee code is required" };
      const existing = await db.employee.findUnique({ where: { companyId_employeeCode: { companyId, employeeCode: typedCode } } });
      if (existing) return { ok: false, errorCode: "CODE_TAKEN", error: "Employee code already exists" };
    }

    // Employees never store a plaintext PIN. New PINs are bcrypt-hashed into
    // pinHash for constant-time kiosk verification.
    const pinHash = d.pinCode ? await hashPassword(d.pinCode) : null;
    const data = {
      companyId,
      fullName: d.fullName,
      phone: d.phone || null,
      email: d.email || null,
      jobTitle: d.jobTitle || null,
      branchId: d.branchId,
      departmentId: d.departmentId || null,
      // The department's directorate wins; otherwise the one picked on the form.
      divisionId: await divisionForEmployee(companyId, d.departmentId || null, String(formData.get("divisionId") ?? "") || null),
      employmentType: d.employmentType,
      defaultShiftPolicyId: d.defaultShiftPolicyId || null,
      dailyWorkMinutes: pattern.dailyWorkMinutes,
      weeklyDaysOff: pattern.weeklyDaysOff,
      pinHash,
      status: "ACTIVE" as const,
      startDate: dayKeyFromYmd(startInput),
      startDateConfirmed: true,
    };

    let emp: { id: string; employeeCode: string };
    if (useDepartmentNumbering) {
      // The department row is locked while its next code is chosen, so two
      // employees saved together get different codes. If a hand-typed code
      // in another department wins the race, the unique index rejects the
      // insert and we allocate once more.
      for (let attempt = 0; ; attempt++) {
        try {
          emp = await db.$transaction(async (tx) => {
            const next = await allocateEmployeeCode(tx, companyId, dept!.id);
            if (!next) throw new Error("EMPLOYEE_CODE_NOT_ALLOCATED");
            return tx.employee.create({ data: { ...data, employeeCode: next.code }, select: { id: true, employeeCode: true } });
          });
          break;
        } catch (e) {
          if (e instanceof EmployeeCodeRangeFullError) {
            return { ok: false, errorCode: "CODE_RANGE_FULL", error: "This department's employee number range is full." };
          }
          if (isUniqueViolation(e) && attempt === 0) continue;
          throw e;
        }
      }
    } else {
      try {
        emp = await db.employee.create({ data: { ...data, employeeCode: typedCode }, select: { id: true, employeeCode: true } });
      } catch (e) {
        if (isUniqueViolation(e)) return { ok: false, errorCode: "CODE_TAKEN", error: "Employee code already exists" };
        throw e;
      }
    }
    await logTenantEvent({ companyId, actorId: s.sub, actorEmail: s.email, action: "EMPLOYEE_CREATED", entityType: "Employee", entityId: emp.id });
    revalidatePath("/employees");
    revalidatePath("/onboarding");
    if (useDepartmentNumbering) {
      revalidatePath("/departments");
      revalidatePath("/hr/departments");
    }
    return { ok: true, employeeCode: emp.employeeCode };
  } catch (e) {
    console.error("[actions] createEmployeeAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

export async function updateEmployeeAction(employeeId: string, data: Record<string, any>) {
  try {
    const base = await requireTenant();
    const emp = await db.employee.findFirst({ where: { id: employeeId, companyId: base.tenantId } });
    if (!emp) return { ok: false, error: "Employee not found" };
    const { session: s } = await requirePermission("employees.edit", {
      branchId: emp.branchId,
      departmentId: emp.departmentId,
      targetUserId: emp.userId,
    });
    // pinCode is NOT a writable field. A new PIN is bcrypt-hashed and stored in
    // pinHash, replacing any previous hash so the old PIN stops working.
    const allowed = ["fullName", "arabicName", "phone", "email", "jobTitle", "branchId", "departmentId", "employmentType", "defaultShiftPolicyId", "status", "employeeCode"];
    const safeData: Record<string, any> = {};
    for (const key of allowed) {
      if (key in data) safeData[key] = data[key];
    }
    if ("pinCode" in data && data.pinCode != null && String(data.pinCode) !== "") {
      safeData.pinHash = await hashPassword(String(data.pinCode));
    }
    if (safeData.branchId) {
      const branch = await db.branch.findFirst({ where: { id: safeData.branchId, companyId: s.tenantId!, deletedAt: null } });
      if (!branch) return { ok: false, error: "Branch not found or does not belong to your company" };
    }
    await db.employee.update({ where: { id: employeeId, companyId: s.tenantId! }, data: safeData });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "EMPLOYEE_EDITED", entityType: "Employee", entityId: employeeId });
    revalidatePath("/employees");
    revalidatePath(`/employees/${employeeId}`);
    return { ok: true };
  } catch (e) {
    console.error("[actions] updateEmployeeAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

export type WorkRulesFormState = { ok: boolean; error?: string; errorCode?: "INVALID_DAILY_HOURS" | "FORBIDDEN" | "NOT_FOUND" };

/**
 * An employee's own work rules: daily working minutes and weekly days off
 * (employees.edit in the employee's scope). Clocking at any branch is set
 * separately (it needs attendance.manage).
 */
export async function updateEmployeeWorkRulesAction(employeeId: string, _prev: WorkRulesFormState, formData: FormData): Promise<WorkRulesFormState> {
  try {
    const base = await requireTenant();
    const emp = await db.employee.findFirst({ where: { id: employeeId, companyId: base.tenantId, deletedAt: null } });
    if (!emp) return { ok: false, errorCode: "NOT_FOUND", error: "Employee not found" };
    const scope = { branchId: emp.branchId, departmentId: emp.departmentId, targetUserId: emp.userId };
    const decision = await evaluatePermission({ companyId: base.tenantId, userId: base.sub, legacyRole: base.role, permission: "employees.edit", scope });
    if (!decision.allowed) return { ok: false, errorCode: "FORBIDDEN", error: "Permission denied" };
    if (decision.source === "legacy" && isManager(base.role) && (!emp.branchId || !(await getManagedBranchIds(base.sub, base.tenantId)).includes(emp.branchId))) {
      return { ok: false, errorCode: "FORBIDDEN", error: "Permission denied" };
    }
    const maxShift = await companyMaxShiftMinutes(base.tenantId);
    const pattern = parseWorkPatternForm(formData, maxShift);
    if (!pattern.ok) return { ok: false, errorCode: pattern.error, error: dailyHoursError(maxShift) };

    const data: { dailyWorkMinutes: number | null; weeklyDaysOff: string | null; canClockAtAnyBranch?: boolean; attendanceExempt?: boolean } = {
      dailyWorkMinutes: pattern.dailyWorkMinutes,
      weeklyDaysOff: pattern.weeklyDaysOff,
    };
    // "Clock at any branch" is an attendance control: only users who manage
    // attendance for this employee (owner / HR by default) may change it.
    if (formData.get("anyBranchField") === "1") {
      const attendance = await evaluatePermission({ companyId: base.tenantId, userId: base.sub, legacyRole: base.role, permission: "attendance.manage", scope });
      if (!attendance.allowed) return { ok: false, errorCode: "FORBIDDEN", error: "Permission denied" };
      data.canClockAtAnyBranch = formData.get("canClockAtAnyBranch") === "true";
      data.attendanceExempt = formData.get("attendanceExempt") === "true";
    }
    await db.employee.update({ where: { id: employeeId, companyId: base.tenantId }, data });
    await logTenantEvent({
      companyId: base.tenantId,
      actorId: base.sub,
      actorEmail: base.email,
      action: "EMPLOYEE_WORK_RULES_UPDATED",
      entityType: "Employee",
      entityId: employeeId,
      beforeData: { dailyWorkMinutes: emp.dailyWorkMinutes, weeklyDaysOff: emp.weeklyDaysOff, canClockAtAnyBranch: emp.canClockAtAnyBranch, attendanceExempt: emp.attendanceExempt },
      afterData: data,
    });
    revalidatePath(`/employees/${employeeId}`);
    return { ok: true };
  } catch (e) {
    console.error("[actions] updateEmployeeWorkRulesAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

export async function deleteEmployeeAction(employeeId: string) {
  try {
    const base = await requireTenant();
    const emp = await db.employee.findFirst({ where: { id: employeeId, companyId: base.tenantId, deletedAt: null } });
    if (!emp) return { ok: false, error: "Employee not found" };
    const { session: s } = await requirePermission("employees.deactivate", {
      branchId: emp.branchId,
      departmentId: emp.departmentId,
      targetUserId: emp.userId,
    });
    await db.employee.update({ where: { id: employeeId, companyId: s.tenantId! }, data: { status: "LEFT", endDate: emp.endDate ?? new Date(new Date().toISOString().slice(0, 10)) } });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "EMPLOYEE_EDITED", entityType: "Employee", entityId: employeeId, reason: "Deactivated" });
    revalidatePath("/employees");
    return { ok: true };
  } catch (e) {
    console.error("[actions] deleteEmployeeAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

// ─────────────────────────────────────────────
// Shift policies CRUD
// ─────────────────────────────────────────────

const PolicySchema = z.object({
  name: z.string().min(1),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  breakMinutes: z.coerce.number().int().min(0).default(0),
  lateGraceMinutes: z.coerce.number().int().min(0).default(10),
  earlyLeaveGraceMinutes: z.coerce.number().int().min(0).default(0),
  overtimeStartsAfterMinutes: z.coerce.number().int().min(0).default(480),
  weekendDays: z.string().default(DEFAULT_WEEKEND_DAYS).transform((value) => serializeWeekendDays(value.split(","))),
  requiresOvertimeApproval: z.enum(["true", "false"]).or(z.boolean()).default(true),
  allowsMobileClockIn: z.enum(["true", "false"]).or(z.boolean()).default(true),
  allowsKioskClockIn: z.enum(["true", "false"]).or(z.boolean()).default(true),
  allowNoScheduleClockIn: z.enum(["true", "false"]).or(z.boolean()).default(false),
});

export async function createPolicyAction(prev: any, formData: FormData) {
  try {
    const { session: s } = await requirePermission("shift_policies.manage");
    const parsed = PolicySchema.safeParse({
      name: formData.get("name"),
      startTime: formData.get("startTime"),
      endTime: formData.get("endTime"),
      breakMinutes: formData.get("breakMinutes"),
      lateGraceMinutes: formData.get("lateGraceMinutes"),
      earlyLeaveGraceMinutes: formData.get("earlyLeaveGraceMinutes"),
      overtimeStartsAfterMinutes: formData.get("overtimeStartsAfterMinutes"),
      weekendDays: formData.get("weekendDays") ?? undefined,
      requiresOvertimeApproval: formData.get("requiresOvertimeApproval") ?? "true",
      allowsMobileClockIn: formData.get("allowsMobileClockIn") ?? "true",
      allowsKioskClockIn: formData.get("allowsKioskClockIn") ?? "true",
      allowNoScheduleClockIn: formData.get("allowNoScheduleClockIn") ?? "false",
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const d: any = parsed.data;
    d.requiresOvertimeApproval = d.requiresOvertimeApproval === true || d.requiresOvertimeApproval === "true";
    d.allowsMobileClockIn = d.allowsMobileClockIn === true || d.allowsMobileClockIn === "true";
    d.allowsKioskClockIn = d.allowsKioskClockIn === true || d.allowsKioskClockIn === "true";
    d.allowNoScheduleClockIn = d.allowNoScheduleClockIn === true || d.allowNoScheduleClockIn === "true";
    const policy = await db.shiftPolicy.create({ data: { companyId: s.tenantId!, ...d, status: "ACTIVE" } });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "SHIFT_POLICY_CREATED", entityType: "ShiftPolicy", entityId: policy.id });
    revalidatePath("/policies");
    return { ok: true };
  } catch (e) {
    console.error("[actions] createPolicyAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

// ─────────────────────────────────────────────
// Schedules — single + bulk
// ─────────────────────────────────────────────

import { getManagedBranchIds } from "@/lib/hr/permissions";
import { addDaysYmd, dayKeyFromYmd, isYmd, shiftInstants, weekdayOfYmd, ymdFromDayKey } from "@/lib/time/tenant-time";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { hasOwnDaysOff, isWeeklyDayOff } from "@/lib/attendance/work-rules";
import { loadHolidayYmds } from "@/lib/attendance/holidays";

function isManager(role: string) { return role === "BRANCH_MANAGER"; }

const ScheduleSchema = z.object({
  employeeId: z.string().min(1),
  branchId: z.string().min(1),
  date: z.string().min(1),
  shiftPolicyId: z.string().min(1),
  plannedStart: z.string().optional(),
  plannedEnd: z.string().optional(),
});

export async function createScheduleAction(prev: any, formData: FormData) {
  try {
    const s = await requireTenant();
    const parsed = ScheduleSchema.safeParse({
      employeeId: formData.get("employeeId"),
      branchId: formData.get("branchId"),
      date: formData.get("date"),
      shiftPolicyId: formData.get("shiftPolicyId"),
      plannedStart: formData.get("plannedStart") || undefined,
      plannedEnd: formData.get("plannedEnd") || undefined,
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const d = parsed.data;

    const employee = await db.employee.findFirst({ where: { id: d.employeeId, companyId: s.tenantId, deletedAt: null } });
    if (!employee) return { ok: false, error: "Employee not found or inactive" };
    if (employee.branchId !== d.branchId) return { ok: false, error: "Employee must belong to the selected branch" };

    const authorization = await evaluatePermission({
      companyId: s.tenantId,
      userId: s.sub,
      legacyRole: s.role,
      permission: "schedules.manage",
      scope: { branchId: d.branchId, departmentId: employee.departmentId, targetEmployeeId: employee.id, targetUserId: employee.userId, divisionId: employee.divisionId },
    });
    if (!authorization.allowed) return { ok: false, error: "Permission denied" };

    if (authorization.source === "legacy" && isManager(s.role!)) {
      const managedBranches = await getManagedBranchIds(s.sub, s.tenantId!);
      if (!managedBranches.includes(d.branchId)) return { ok: false, error: "Cannot schedule for branches you don't manage" };
    }

    if (!isYmd(d.date)) return { ok: false, error: "Invalid date" };
    // The employee's own weekly days off are never scheduled. (A public
    // holiday may still be scheduled on purpose: that shift is holiday work.)
    if (hasOwnDaysOff(employee) && isWeeklyDayOff(d.date, parseWeekendDays(employee.weeklyDaysOff))) {
      return { ok: false, error: "This date is the employee's weekly day off" };
    }
    const date = dayKeyFromYmd(d.date);
    const policy = await db.shiftPolicy.findFirst({ where: { id: d.shiftPolicyId, companyId: s.tenantId! } });
    if (!policy) return { ok: false, error: "Shift policy not found" };

    const timeZone = await getCompanyTimeZone(s.tenantId!);
    const { expectedStart, expectedEnd } = d.plannedStart && d.plannedEnd
      ? shiftInstants(d.date, d.plannedStart, d.plannedEnd, timeZone)
      : shiftInstants(d.date, policy.startTime, policy.endTime, timeZone);

    const existing = await db.schedule.findUnique({ where: { companyId_employeeId_date: { companyId: s.tenantId!, employeeId: d.employeeId, date } } });
    if (existing) return { ok: false, error: "Schedule already exists for this employee on this date." };

    const overlaps = await db.schedule.findMany({
      where: { companyId: s.tenantId!, employeeId: d.employeeId, expectedStart: { lt: expectedEnd }, expectedEnd: { gt: expectedStart } },
    });
    if (overlaps.length > 0) return { ok: false, error: "Schedule overlaps with an existing shift for this employee" };

    try {
      await db.schedule.create({
        data: { companyId: s.tenantId!, employeeId: d.employeeId, branchId: d.branchId, date, shiftPolicyId: d.shiftPolicyId, expectedStart, expectedEnd, status: "SCHEDULED" },
      });
      await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "SCHEDULE_CREATED", entityType: "Schedule" });
    } catch (e: any) {
      if (e?.code === "P2002") return { ok: false, error: "Schedule already exists for this employee on this date." };
      throw e;
    }
    revalidatePath("/schedules");
    revalidatePath("/my-schedule");
    return { ok: true };
  } catch (e) {
    console.error("[actions] createScheduleAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

export async function updateScheduleAction(scheduleId: string, data: { shiftPolicyId?: string; plannedStart?: string; plannedEnd?: string; notes?: string; status?: string }) {
  try {
    const s = await requireTenant();
    const schedule = await db.schedule.findFirst({ where: { id: scheduleId, companyId: s.tenantId! } });
    if (!schedule) return { ok: false, error: "Schedule not found" };
    const employee = await db.employee.findFirst({
      where: { id: schedule.employeeId, companyId: s.tenantId, deletedAt: null },
      select: { id: true, branchId: true, departmentId: true, userId: true, divisionId: true },
    });
    if (!employee) return { ok: false, error: "Employee not found" };
    const authorization = await evaluatePermission({
      companyId: s.tenantId,
      userId: s.sub,
      legacyRole: s.role,
      permission: "schedules.manage",
      scope: { branchId: schedule.branchId ?? employee.branchId, departmentId: employee.departmentId, targetEmployeeId: employee.id, targetUserId: employee.userId, divisionId: employee.divisionId },
    });
    if (!authorization.allowed) return { ok: false, error: "Permission denied" };

    if (authorization.source === "legacy" && isManager(s.role!) && schedule.branchId) {
      const managedBranches = await getManagedBranchIds(s.sub, s.tenantId!);
      if (!managedBranches.includes(schedule.branchId)) return { ok: false, error: "Cannot edit schedules for branches you don't manage" };
    }

    const updates: any = {};

    if (data.shiftPolicyId) {
      const policy = await db.shiftPolicy.findFirst({ where: { id: data.shiftPolicyId, companyId: s.tenantId! } });
      if (!policy) return { ok: false, error: "Shift policy not found" };
      updates.shiftPolicyId = data.shiftPolicyId;
      if (!data.plannedStart && !data.plannedEnd) {
        const timeZone = await getCompanyTimeZone(s.tenantId!);
        const { expectedStart, expectedEnd } = shiftInstants(ymdFromDayKey(schedule.date), policy.startTime, policy.endTime, timeZone);
        updates.expectedStart = expectedStart;
        updates.expectedEnd = expectedEnd;
      }
    }

    if (data.plannedStart && data.plannedEnd) {
      const timeZone = await getCompanyTimeZone(s.tenantId!);
      const { expectedStart, expectedEnd } = shiftInstants(ymdFromDayKey(schedule.date), data.plannedStart, data.plannedEnd, timeZone);
      updates.expectedStart = expectedStart;
      updates.expectedEnd = expectedEnd;
    }

    if (data.notes !== undefined) updates.notes = data.notes;
    if (data.status) updates.status = data.status;

    await db.schedule.update({ where: { id: scheduleId }, data: updates });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "SCHEDULE_EDITED", entityType: "Schedule", entityId: scheduleId });
    revalidatePath("/schedules");
    revalidatePath("/my-schedule");
    return { ok: true };
  } catch (e) {
    console.error("[actions] updateScheduleAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

const BulkScheduleSchema = z.object({
  branchId: z.string().min(1),
  employeeIds: z.string().min(1),
  dateFrom: z.string().min(1),
  dateTo: z.string().min(1),
  shiftPolicyId: z.string().min(1),
  weekendDays: z.string().default(DEFAULT_WEEKEND_DAYS).transform((value) => serializeWeekendDays(value.split(","))),
});

export async function bulkScheduleAction(prev: any, formData: FormData) {
  try {
    const s = await requireTenant();
    const parsed = BulkScheduleSchema.safeParse({
      branchId: formData.get("branchId"),
      employeeIds: formData.get("employeeIds"),
      dateFrom: formData.get("dateFrom"),
      dateTo: formData.get("dateTo"),
      shiftPolicyId: formData.get("shiftPolicyId"),
      weekendDays: formData.get("weekendDays") ?? undefined,
    });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
    const d = parsed.data;
    const employeeIds = d.employeeIds.split(",").filter(Boolean);
    if (employeeIds.length === 0) return { ok: false, error: "Select at least one employee" };
    const policy = await db.shiftPolicy.findFirst({ where: { id: d.shiftPolicyId, companyId: s.tenantId! } });
    if (!policy) return { ok: false, error: "Shift policy not found" };

    // Always bind selected employees to the target branch; this is a data-
    // integrity rule, not merely a branch-manager role rule.
    const branchEmps = await db.employee.findMany({ where: { companyId: s.tenantId, branchId: d.branchId, deletedAt: null }, select: { id: true, weeklyDaysOff: true } });
    const allowedIds = new Set(branchEmps.map((e) => e.id));
    const invalid = employeeIds.filter((id) => !allowedIds.has(id));
    if (invalid.length > 0) return { ok: false, error: "Some employees do not belong to the selected branch" };

    const authorization = await evaluatePermission({
      companyId: s.tenantId,
      userId: s.sub,
      legacyRole: s.role,
      permission: "schedules.manage",
      scope: { branchId: d.branchId },
    });
    if (!authorization.allowed) return { ok: false, error: "Permission denied" };

    if (authorization.source === "legacy" && isManager(s.role!)) {
      const managedBranches = await getManagedBranchIds(s.sub, s.tenantId);
      if (!managedBranches.includes(d.branchId)) return { ok: false, error: "Cannot schedule for branches you don't manage" };
    }

    const weekendNums = new Set(parseWeekendDays(d.weekendDays).map((day) => WEEKDAY_NUMBERS[day]));
    if (!isYmd(d.dateFrom) || !isYmd(d.dateTo)) return { ok: false, error: "Invalid date" };
    if (d.dateTo < d.dateFrom) return { ok: false, error: "End date must be after start date" };
    const timeZone = await getCompanyTimeZone(s.tenantId!);
    // Public holidays are never generated; an employee's own weekly days off
    // replace the form's days off for that employee.
    const holidayYmds = await loadHolidayYmds(s.tenantId, d.dateFrom, d.dateTo);
    const patternById = new Map(branchEmps.map((e) => [e.id, e]));

    let created = 0;
    let skipped = 0;
    let conflicts = 0;
    let daysOffSkipped = 0;
    let holidaysSkipped = 0;
    for (const empId of employeeIds) {
      const pattern = patternById.get(empId);
      const ownDaysOff = hasOwnDaysOff(pattern) ? parseWeekendDays(pattern!.weeklyDaysOff) : null;
      for (let ymd = d.dateFrom; ymd <= d.dateTo; ymd = addDaysYmd(ymd, 1)) {
        if (holidayYmds.has(ymd)) { holidaysSkipped++; continue; }
        if (ownDaysOff ? isWeeklyDayOff(ymd, ownDaysOff) : weekendNums.has(weekdayOfYmd(ymd))) {
          if (ownDaysOff) daysOffSkipped++;
          continue;
        }
        const date = dayKeyFromYmd(ymd);
        const existing = await db.schedule.findUnique({ where: { companyId_employeeId_date: { companyId: s.tenantId!, employeeId: empId, date } } });
        if (existing) { skipped++; continue; }
        const { expectedStart, expectedEnd } = shiftInstants(ymd, policy.startTime, policy.endTime, timeZone);
        const overlap = await db.schedule.findFirst({
          where: { companyId: s.tenantId!, employeeId: empId, expectedStart: { lt: expectedEnd }, expectedEnd: { gt: expectedStart } },
        });
        if (overlap) { conflicts++; continue; }
        await db.schedule.create({ data: { companyId: s.tenantId!, employeeId: empId, branchId: d.branchId, date, shiftPolicyId: d.shiftPolicyId, expectedStart, expectedEnd, status: "SCHEDULED" } });
        created++;
      }
    }
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "SCHEDULE_GENERATED", reason: `Bulk: created ${created}, skipped ${skipped}, conflicts ${conflicts}, own days off ${daysOffSkipped}, holidays ${holidaysSkipped}` });
    revalidatePath("/schedules");
    revalidatePath("/my-schedule");
    return { ok: true, created, skipped, conflicts, daysOffSkipped, holidaysSkipped };
  } catch (e) {
    console.error("[actions] bulkScheduleAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

export async function deleteScheduleAction(scheduleId: string) {
  try {
    const s = await requireTenant();
    const schedule = await db.schedule.findFirst({ where: { id: scheduleId, companyId: s.tenantId! } });
    if (!schedule) return { ok: false, error: "Schedule not found" };
    const employee = await db.employee.findFirst({
      where: { id: schedule.employeeId, companyId: s.tenantId, deletedAt: null },
      select: { id: true, branchId: true, departmentId: true, userId: true, divisionId: true },
    });
    if (!employee) return { ok: false, error: "Employee not found" };
    const authorization = await evaluatePermission({
      companyId: s.tenantId,
      userId: s.sub,
      legacyRole: s.role,
      permission: "schedules.manage",
      scope: { branchId: schedule.branchId ?? employee.branchId, departmentId: employee.departmentId, targetEmployeeId: employee.id, targetUserId: employee.userId, divisionId: employee.divisionId },
    });
    if (!authorization.allowed) return { ok: false, error: "Permission denied" };
    if (authorization.source === "legacy" && typeof s.role === "string" && isManager(s.role) && schedule.branchId) {
      const managedBranches = await getManagedBranchIds(s.sub, s.tenantId!);
      if (!managedBranches.includes(schedule.branchId)) return { ok: false, error: "Cannot delete schedule for branches you don't manage" };
    }
    await db.schedule.delete({ where: { id: scheduleId } });
    await logTenantEvent({ companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "SCHEDULE_DELETED", entityType: "Schedule", entityId: scheduleId });
    revalidatePath("/schedules");
    revalidatePath("/my-schedule");
    return { ok: true };
  } catch (e) {
    console.error("[actions] deleteScheduleAction failed:", e);
    return { ok: false, error: "An unexpected error occurred. Please try again." };
  }
}

export type PlacementFormState = { ok: boolean; errorCode?: "FORBIDDEN" | "NOT_FOUND" | "BRANCH_REQUIRED" | "BRANCH_NOT_FOUND" | "DEPARTMENT_NOT_FOUND" | "DIVISION_NOT_FOUND" | "MANAGER_NOT_FOUND" | "LOOP" } | null;

/**
 * Moves an employee to another branch / department / directorate. The editor
 * needs employees.edit both where the employee is now and where they go, so
 * nobody can move people into (or out of) a team they don't manage. A
 * department that sits in a directorate decides the directorate. Past
 * attendance, payroll and tasks stay where they were recorded.
 */
export async function updateEmployeePlacementAction(employeeId: string, _prev: PlacementFormState, formData: FormData): Promise<PlacementFormState> {
  try {
    const base = await requireTenant();
    const emp = await db.employee.findFirst({ where: { id: employeeId, companyId: base.tenantId, deletedAt: null } });
    if (!emp) return { ok: false, errorCode: "NOT_FOUND" };
    const branchId = String(formData.get("branchId") ?? "");
    const departmentId = String(formData.get("departmentId") ?? "") || null;
    const requestedDivision = String(formData.get("divisionId") ?? "") || null;
    if (!branchId) return { ok: false, errorCode: "BRANCH_REQUIRED" };
    const [branch, department] = await Promise.all([
      db.branch.findFirst({ where: { id: branchId, companyId: base.tenantId, deletedAt: null }, select: { id: true } }),
      departmentId ? db.department.findFirst({ where: { id: departmentId, companyId: base.tenantId }, select: { id: true } }) : Promise.resolve(null),
    ]);
    if (!branch) return { ok: false, errorCode: "BRANCH_NOT_FOUND" };
    if (departmentId && !department) return { ok: false, errorCode: "DEPARTMENT_NOT_FOUND" };
    if (requestedDivision && !(await db.division.findFirst({ where: { id: requestedDivision, companyId: base.tenantId, active: true }, select: { id: true } }))) return { ok: false, errorCode: "DIVISION_NOT_FOUND" };

    const check = async (scope: { branchId: string | null; departmentId: string | null; targetUserId?: string | null }) => {
      const decision = await evaluatePermission({ companyId: base.tenantId, userId: base.sub, legacyRole: base.role, permission: "employees.edit", scope });
      if (!decision.allowed) return false;
      if (decision.source === "legacy" && isManager(base.role)) {
        return !!scope.branchId && (await getManagedBranchIds(base.sub, base.tenantId)).includes(scope.branchId);
      }
      return true;
    };
    if (!(await check({ branchId: emp.branchId, departmentId: emp.departmentId, targetUserId: emp.userId }))) return { ok: false, errorCode: "FORBIDDEN" };
    if (!(await check({ branchId, departmentId }))) return { ok: false, errorCode: "FORBIDDEN" };

    // The direct manager gets the team's requests, so only whoever runs the company structure may choose one.
    const managerField = formData.get("managerId");
    const managerId = managerField === null ? emp.managerId : String(managerField) || null;
    if (managerId !== emp.managerId) {
      const structure = await evaluatePermission({ companyId: base.tenantId, userId: base.sub, legacyRole: base.role, permission: "departments.manage" });
      if (!structure.allowed) return { ok: false, errorCode: "FORBIDDEN" };
      const set = await setDirectManager(base.tenantId, [employeeId], managerId);
      if (!set.ok) return { ok: false, errorCode: set.error };
    }
    const divisionId = await divisionForEmployee(base.tenantId, departmentId, requestedDivision);
    const before = { branchId: emp.branchId, departmentId: emp.departmentId, divisionId: emp.divisionId };
    const after = { branchId, departmentId, divisionId };
    await db.employee.update({ where: { id: employeeId, companyId: base.tenantId }, data: after });
    await logTenantEvent({ companyId: base.tenantId, actorId: base.sub, actorEmail: base.email, action: "EMPLOYEE_TRANSFERRED", entityType: "Employee", entityId: employeeId, beforeData: { ...before, managerId: emp.managerId }, afterData: { ...after, managerId } });
    revalidatePath(`/employees/${employeeId}`);
    revalidatePath("/employees");
    revalidatePath("/hr/org");
    return { ok: true };
  } catch (e) {
    console.error("[actions] updateEmployeePlacementAction failed:", e);
    return { ok: false, errorCode: "FORBIDDEN" };
  }
}

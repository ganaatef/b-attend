"use server";

import { revalidatePath } from "next/cache";
import { tryPayrollTransitionLock } from "@/lib/hr/payroll-guard";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { loadRuleForMonth } from "@/lib/hr/payroll-rules";
import { payrollMonthOf } from "@/lib/hr/payroll-period";
import { StatutoryConfigSchema, statutoryConfigFrom, withLawFigures } from "@/lib/hr/statutory-config";

export type StatutoryFormState = { ok: boolean; error?: string; enrolled?: number };

const pct = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n / 100 : NaN;
};
const int = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").replace(/[,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n) : NaN;
};
const borne = (v: FormDataEntryValue | null) => (v === "COMPANY" ? "COMPANY" : "EMPLOYEE");

/** Saves this company's insurance / tax / martyrs fund setup. */
export async function saveStatutoryConfigAction(_prev: StatutoryFormState | null, formData: FormData): Promise<StatutoryFormState> {
  try {
    const { session: s } = await requirePermission("payroll.manage");
    const result = await db.$transaction(async tx => {
      if (!await tryPayrollTransitionLock(tx, s.tenantId!)) return { ok: false as const, error: "BUSY" };
      const settings = await tx.companySettings.findUnique({ where: { companyId: s.tenantId! }, select: { statutoryConfig: true } });
      const before = statutoryConfigFrom(settings?.statutoryConfig);
      const confirm = formData.get("confirm") === "on";
      const user = await tx.user.findFirst({ where: { id: s.sub, companyId: s.tenantId! }, select: { name: true } });
      const parsed = StatutoryConfigSchema.safeParse({
        insurance: {
          enabled: formData.get("insuranceEnabled") === "on",
          employeeRate: pct(formData.get("insuranceEmployeeRate")),
          employerRate: pct(formData.get("insuranceEmployerRate")),
          minWage: int(formData.get("insuranceMinWage")),
          maxWage: int(formData.get("insuranceMaxWage")),
          borneBy: borne(formData.get("insuranceBorneBy")),
        },
        tax: {
          enabled: formData.get("taxEnabled") === "on",
          annualPersonalExemption: int(formData.get("taxExemption")),
          borneBy: borne(formData.get("taxBorneBy")),
        },
        martyrs: {
          enabled: formData.get("martyrsEnabled") === "on",
          rate: pct(formData.get("martyrsRate")),
          borneBy: borne(formData.get("martyrsBorneBy")),
        },
        enrollNewEmployees: before.enrollNewEmployees,
        confirmedAt: confirm ? new Date().toISOString() : null,
        confirmedByName: confirm ? (user?.name ?? s.email) : null,
      });
      if (!parsed.success) return { ok: false as const, error: "INVALID" };
      // Still the law's figures as shown on the page: keep following the law. Typed over: they are the company's own now.
      if (before.insurance.followLaw) {
        const month = await payrollMonthOf(s.tenantId!, new Date(), tx);
        const shown = withLawFigures(before, (await loadRuleForMonth("social_insurance", month.year, month.month, tx))?.value).insurance;
        const typed = parsed.data.insurance;
        parsed.data.insurance.followLaw = (["employeeRate", "employerRate", "minWage", "maxWage"] as const).every((key) => Math.abs(typed[key] - shown[key]) < 1e-9);
      }

      await tx.companySettings.upsert({
        where: { companyId: s.tenantId! },
        create: { companyId: s.tenantId!, statutoryConfig: JSON.stringify(parsed.data) },
        update: { statutoryConfig: JSON.stringify(parsed.data) },
      });

      // Optional: enrol every active employee in social insurance at once.
      let enrolled: number | undefined;
      if (formData.get("enrollAll") === "on") {
        const res = await tx.payrollProfile.updateMany({ where: { companyId: s.tenantId!, active: true, insuranceEnrolled: false }, data: { insuranceEnrolled: true } });
        enrolled = res.count;
      }

      return { ok: true as const, before, config: parsed.data, enrolled };
    }, { isolationLevel: "ReadCommitted", timeout: 30_000 });
    if (!result.ok) return result;
    const { before, config, enrolled } = result;
    await logTenantEvent({
      companyId: s.tenantId!, actorId: s.sub, actorEmail: s.email, action: "SETTINGS_UPDATED", entityType: "CompanySettings",
      reason: "Payroll insurance and tax setup", beforeData: before, afterData: { ...config, enrolledAll: enrolled ?? 0 },
    });
    revalidatePath("/settings/payroll-statutory");
    return { ok: true, enrolled };
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("PERMISSION_DENIED")) return { ok: false, error: "FORBIDDEN" };
    console.error("[settings] saveStatutoryConfigAction failed:", e);
    return { ok: false, error: "FAILED" };
  }
}

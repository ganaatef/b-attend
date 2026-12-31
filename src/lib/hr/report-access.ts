/**
 * One authorization policy for HR report previews and workbook downloads.
 * A module grant never broadens the export grant (or vice versa).
 */
import type { Prisma } from "@prisma/client";
import { getPermissionAccessScopes, type PermissionAccessScopes } from "@/lib/auth/authorization";
import { hasTeamAccess, teamEmployeeScopeWhere } from "@/lib/auth/employee-directory-scope";
import { getPlanHrFeaturesForSlug, getTenantPlanSlug, type HrFeatureKey } from "@/lib/hr/feature-gates";
import { HR_PERMISSION_IAM_MAP, type HrPermission } from "@/lib/hr/permissions";

type Definition = { feature: HrFeatureKey; permission: HrPermission | null; tenantOnly?: boolean };
export const HR_REPORTS = {
  "employee-master": { feature: "hr_core", permission: null },
  headcount: { feature: "hr_core", permission: null },
  "contracts-expiry": { feature: "hr_core", permission: "MANAGE_CONTRACTS" },
  "documents-expiry": { feature: "hr_documents", permission: "MANAGE_DOCUMENTS" },
  "missing-documents": { feature: "hr_documents", permission: "MANAGE_DOCUMENTS" },
  "leave-balance": { feature: "hr_leave", permission: null },
  "leave-usage": { feature: "hr_leave", permission: null },
  warnings: { feature: "hr_core", permission: "MANAGE_WARNINGS" },
  training: { feature: "hr_training", permission: "MANAGE_TRAINING" },
  assets: { feature: "hr_assets", permission: "MANAGE_ASSETS" },
  onboarding: { feature: "hr_core", permission: "MANAGE_ONBOARDING" },
  offboarding: { feature: "hr_core", permission: "MANAGE_OFFBOARDING" },
  "payroll-profiles": { feature: "hr_payroll", permission: "VIEW_PAYROLL", tenantOnly: true },
  "payroll-runs": { feature: "hr_payroll", permission: "VIEW_PAYROLL", tenantOnly: true },
} as const satisfies Record<string, Definition>;
export type HrReportId = keyof typeof HR_REPORTS;
export const HR_REPORT_IDS = Object.keys(HR_REPORTS) as HrReportId[];
export type HrReportGrant = { employeeWhere: Prisma.EmployeeWhereInput; tenantWide: boolean };
type Actor = { companyId: string; userId: string; legacyRole: string };

export function intersectReportScopes(companyId: string, exportScope: PermissionAccessScopes, moduleScope: PermissionAccessScopes = exportScope): HrReportGrant | null {
  if (!hasTeamAccess(exportScope) || !hasTeamAccess(moduleScope)) return null;
  return {
    employeeWhere: { companyId, deletedAt: null, AND: [teamEmployeeScopeWhere(exportScope), teamEmployeeScopeWhere(moduleScope)] },
    tenantWide: exportScope.tenant && moduleScope.tenant,
  };
}

export async function resolveHrReportAccess(actor: Actor) {
  const [exportScope, slug] = await Promise.all([
    getPermissionAccessScopes({ ...actor, permission: "hr.export" }),
    getTenantPlanSlug(actor.companyId),
  ]);
  const features = getPlanHrFeaturesForSlug(slug ?? "");
  const grants = new Map<HrReportId, HrReportGrant>();
  const denials = new Map<HrReportId, "FORBIDDEN" | "PLAN">();
  const canView = hasTeamAccess(exportScope);
  const hasCore = features.includes("hr_core");
  const canExcel = features.includes("hr_excel_export") || features.includes("excel_export");
  if (!canView || !hasCore) return { grants, denials, canView, hasCore, canExcel, tenantWide: exportScope.tenant };

  // Resolve each permission once, and rely on live IAM rather than legacy role labels.
  const scopes = new Map<HrPermission, Promise<PermissionAccessScopes>>();
  for (const id of HR_REPORT_IDS) {
    const def: Definition = HR_REPORTS[id];
    if (!features.includes(def.feature)) { denials.set(id, "PLAN"); continue; }
    // Preserve the deliberate branch-manager exclusions on the old reports page.
    if (actor.legacyRole === "BRANCH_MANAGER" && (def.tenantOnly || id === "offboarding")) {
      denials.set(id, "FORBIDDEN"); continue;
    }
    if (def.permission && !scopes.has(def.permission)) {
      scopes.set(def.permission, getPermissionAccessScopes({ ...actor, permission: HR_PERMISSION_IAM_MAP[def.permission] }));
    }
  }
  const resolvedScopes = new Map(await Promise.all([...scopes].map(async ([key, value]) => [key, await value] as const)));
  for (const id of HR_REPORT_IDS) {
    if (denials.has(id)) continue;
    const def: Definition = HR_REPORTS[id];
    const moduleScope = def.permission ? resolvedScopes.get(def.permission)! : exportScope;
    const grant = intersectReportScopes(actor.companyId, exportScope, moduleScope);
    if (!grant || (def.tenantOnly && !grant.tenantWide)) denials.set(id, "FORBIDDEN");
    else grants.set(id, grant);
  }
  return { grants, denials, canView, hasCore, canExcel, tenantWide: exportScope.tenant };
}

/** Assets may be sensitive across branches; only assigned-to-team assets are visible to scoped roles. */
export function reportAssetWhere(companyId: string, grant: HrReportGrant): Prisma.AssetWhereInput {
  return { companyId, ...(grant.tenantWide ? {} : { assignments: { some: { companyId, status: "ASSIGNED", employee: grant.employeeWhere } } }) };
}

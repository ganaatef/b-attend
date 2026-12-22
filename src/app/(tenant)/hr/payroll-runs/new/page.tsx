import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getRolePermissions, type HrPermission } from "@/lib/hr/permissions";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { NewPayrollRunForm } from "./NewPayrollRunForm";
import { payrollMonthOf } from "@/lib/hr/payroll-period";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function NewPayrollRunPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "BRANCH_MANAGER" || session.role === "EMPLOYEE") return <NoAccess />;
  if (!hasPerm(session.role, "MANAGE_PAYROLL")) return <NoAccess />;

  const featureCheck = await canUseHrFeature(session.tenantId, "hr_payroll");
  if (!featureCheck.allowed) notFound();

  const current = await payrollMonthOf(session.tenantId);
  return <NewPayrollRunForm currentMonth={current.month} currentYear={current.year} />;
}

import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { hasHrPermission } from "@/lib/hr/permissions";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { NewPayrollRunForm } from "./NewPayrollRunForm";
import { payrollMonthOf } from "@/lib/hr/payroll-period";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";
/** A thousand employees take a while. */
export const maxDuration = 300;

export default async function NewPayrollRunPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (!(await hasHrPermission("MANAGE_PAYROLL"))) return <NoAccess />;

  const featureCheck = await canUseHrFeature(session.tenantId, "hr_payroll");
  if (!featureCheck.allowed) notFound();

  const current = await payrollMonthOf(session.tenantId);
  return <NewPayrollRunForm currentMonth={current.month} currentYear={current.year} />;
}

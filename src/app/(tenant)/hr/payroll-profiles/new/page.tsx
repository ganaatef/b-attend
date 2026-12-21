import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getRolePermissions, type HrPermission } from "@/lib/hr/permissions";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { PayrollProfileForm } from "./PayrollProfileForm";
import { PageHeader } from "@/components/app/PageHeader";
import { Wallet } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function NewPayrollProfilePage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "BRANCH_MANAGER" || session.role === "EMPLOYEE") return <NoAccess />;
  if (!hasPerm(session.role, "MANAGE_PAYROLL")) return <NoAccess />;
  const t = await getTranslations("hrPayrollRuns");
  const tNav = await getTranslations("nav");
  const tid = session.tenantId;

  const featureCheck = await canUseHrFeature(tid, "hr_payroll");
  if (!featureCheck.allowed) notFound();

  const employees = await db.employee.findMany({
    where: {
      companyId: tid,
      deletedAt: null,
      status: "ACTIVE",
      payrollProfile: null,
    },
    select: {
      id: true,
      fullName: true,
      employeeCode: true,
      branch: { select: { name: true } },
    },
    orderBy: { fullName: "asc" },
  });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title={t("newPayrollProfile")}
        description={t("taxNote")}
        icon={Wallet}
        back={{ href: "/hr/payroll-profiles", label: tNav("payrollProfiles") }}
      />
      <PayrollProfileForm employees={employees} />
    </div>
  );
}

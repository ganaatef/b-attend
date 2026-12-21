import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getRolePermissions, type HrPermission } from "@/lib/hr/permissions";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { PayrollProfileEditForm } from "./PayrollProfileEditForm";
import { PageHeader } from "@/components/app/PageHeader";
import { Wallet } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function EditPayrollProfilePage({
  params,
}: {
  params: Promise<{ employeeId: string }>;
}) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "BRANCH_MANAGER" || session.role === "EMPLOYEE") return <NoAccess />;
  if (!hasPerm(session.role, "MANAGE_PAYROLL")) return <NoAccess />;
  const tid = session.tenantId;
  const { employeeId } = await params;

  const featureCheck = await canUseHrFeature(tid, "hr_payroll");
  if (!featureCheck.allowed) notFound();

  const profile = await db.payrollProfile.findFirst({
    where: { employeeId, companyId: tid },
    include: {
      employee: {
        select: { id: true, fullName: true, employeeCode: true },
      },
    },
  });
  if (!profile) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title="Edit Payroll Profile"
        description={<>{profile.employee.fullName} ({profile.employee.employeeCode})</>}
        icon={Wallet}
        back={{ href: `/hr/payroll-profiles/${profile.employeeId}`, label: "Payroll Profile" }}
      />
      <PayrollProfileEditForm profile={profile} />
    </div>
  );
}

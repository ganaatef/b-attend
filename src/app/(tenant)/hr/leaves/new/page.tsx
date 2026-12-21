/** /hr/leaves/new — Create new leave request (server wrapper with auth/permission/feature gate) */
import { getSession } from "@/lib/auth/session";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { getRolePermissions, type HrPermission } from "@/lib/hr/permissions";
import { Card } from "@/components/ui/card";
import { Lock } from "lucide-react";
import NewLeaveRequestClient from "./NewLeaveRequestClient";
import { getLocale, getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { getManagedBranchIds } from "@/lib/hr/permissions";
import { ensureDefaultLeaveTypes } from "@/lib/hr/leave-balances";
import { leaveTypeDisplayName } from "@/lib/hr/leave-rules";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function NewLeaveRequestPage() {
  const t = await getTranslations("hrLeaves");
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "EMPLOYEE") return <NoAccess />;

  const tid = session.tenantId;

  const featureCheck = await canUseHrFeature(tid, "hr_leave");
  if (!featureCheck.allowed) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Card className="border-dashed border-amber-300 bg-amber-50/40">
          <div className="pt-6 pb-6 text-center">
            <Lock className="mx-auto h-8 w-8 text-amber-500" />
            <h3 className="mt-2 text-sm font-semibold text-foreground">{t("featureGateTitle")}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{t("upgradeMessage")}</p>
          </div>
        </Card>
      </div>
    );
  }

  if (!hasPerm(session.role, "APPROVE_LEAVE") && !hasPerm(session.role, "MANAGE_LEAVE_BALANCES")) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Card className="border-dashed border-amber-300 bg-amber-50/40">
          <div className="pt-6 pb-6 text-center">
            <Lock className="mx-auto h-8 w-8 text-amber-500" />
            <h3 className="mt-2 text-sm font-semibold text-foreground">{t("permissionRequired")}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{t("noPermission")}</p>
          </div>
        </Card>
      </div>
    );
  }

  const isArabic = (await getLocale()).startsWith("ar");
  await ensureDefaultLeaveTypes(tid);
  const managedBranchIds = session.role === "BRANCH_MANAGER" ? await getManagedBranchIds(session.sub, tid) : null;
  const [employees, leaveTypes] = await Promise.all([
    db.employee.findMany({
      where: { companyId: tid, deletedAt: null, status: "ACTIVE", ...(managedBranchIds ? { branchId: { in: managedBranchIds } } : {}) },
      select: { id: true, fullName: true, employeeCode: true },
      orderBy: { fullName: "asc" },
    }),
    db.leaveType.findMany({ where: { companyId: tid, active: true }, select: { id: true, code: true, name: true, requiresDocument: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <NewLeaveRequestClient
      employees={employees.map((e) => ({ id: e.id, label: `${e.fullName} (${e.employeeCode})` }))}
      leaveTypes={leaveTypes.map((lt) => ({ id: lt.id, label: leaveTypeDisplayName(lt, isArabic), requiresDocument: lt.requiresDocument }))}
    />
  );
}

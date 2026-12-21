import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getRolePermissions, type HrPermission } from "@/lib/hr/permissions";
import { WarningForm } from "./WarningForm";
import { PageHeader } from "@/components/app/PageHeader";
import { AlertTriangle as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function NewWarningPage() {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (!hasPerm(session.role, "MANAGE_WARNINGS")) return <NoAccess />;
  const tid = session.tenantId;

  const employees = await db.employee.findMany({
    where: { companyId: tid, deletedAt: null },
    select: { id: true, fullName: true, employeeCode: true, branch: { select: { name: true } } },
    orderBy: { fullName: "asc" },
  });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title={"New Warning"}
        icon={PageIcon}
        back={{ href: "/hr/warnings", label: "Warnings" }}
      />
      <WarningForm employees={employees} />
    </div>
  );
}

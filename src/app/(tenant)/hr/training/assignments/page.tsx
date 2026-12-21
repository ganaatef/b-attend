import Link from "next/link";
import { dateLocale } from "@/lib/locale-display";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getRolePermissions, type HrPermission, getManagedBranchIds } from "@/lib/hr/permissions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { GraduationCap, Plus, Eye } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { PageHeader } from "@/components/app/PageHeader";
import { GraduationCap as PageIcon } from "lucide-react";
import { StatCard, StatGrid } from "@/components/app/StatCard";
import { AlarmClock as AlarmClockIcon, CheckCircle2 as CheckCircle2Icon, Layers as LayersIcon, Loader as LoaderIcon, UserCheck as UserCheckIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "EMPLOYEE") return <NoAccess />;
  const tid = session.tenantId;
  const t = await getTranslations("hrTraining");
  const locale = await getLocale();
  const params = await searchParams;
  const canManage = hasPerm(session.role, "MANAGE_TRAINING");

  const isBranchManager = session.role === "BRANCH_MANAGER";
  const managedBranchIds = isBranchManager ? await getManagedBranchIds(session.sub, tid) : [];
  const branchFilter = isBranchManager && managedBranchIds.length > 0
    ? { employee: { branchId: { in: managedBranchIds } } }
    : {};

  const where: any = { companyId: tid, ...branchFilter };
  if (params.status) where.status = params.status;

  const assignments = await db.trainingAssignment.findMany({
    where,
    include: {
      employee: { select: { id: true, fullName: true, employeeCode: true } },
      course: { select: { id: true, title: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const total = await db.trainingAssignment.count({ where: { companyId: tid, ...branchFilter } });
  const assignedCount = await db.trainingAssignment.count({ where: { companyId: tid, ...branchFilter, status: "ASSIGNED" } });
  const inProgressCount = await db.trainingAssignment.count({ where: { companyId: tid, ...branchFilter, status: "IN_PROGRESS" } });
  const completedCount = await db.trainingAssignment.count({ where: { companyId: tid, ...branchFilter, status: "COMPLETED" } });
  const overdueCount = await db.trainingAssignment.count({ where: { companyId: tid, ...branchFilter, status: "OVERDUE" } });

  const statusColor = (status: string) => {
    switch (status) {
      case "COMPLETED": return "border-emerald-600/20 bg-emerald-50 text-emerald-800";
      case "OVERDUE": return "bg-destructive/10 text-destructive border-destructive/20";
      case "IN_PROGRESS": return "bg-amber-50 text-amber-700 border-amber-200";
      case "ASSIGNED": return "";
      case "CANCELLED": return "bg-muted text-muted-foreground border-border";
      default: return "";
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title={t("trainingAssignments")}
        description={<>{total} {t("total")} · {assignedCount} {t("assigned")} · {overdueCount} {t("overdue")}</>}
        icon={PageIcon}
        actions={
          <>
            {canManage && (
              <Link href="/hr/training/assignments/new" className="ba-action">
                <Plus className="h-3.5 w-3.5" /> {t("assignTraining")}
              </Link>
            )}
          </>
        }
      />

      <StatGrid columns={5}>
        <StatCard label={t("total")} value={total} icon={LayersIcon} />
        <StatCard label={t("assigned")} value={assignedCount} icon={UserCheckIcon} />
        <StatCard label={t("inProgress")} value={inProgressCount} icon={LoaderIcon} />
        <StatCard label={t("completed")} value={completedCount} icon={CheckCircle2Icon} />
        <StatCard label={t("overdue")} value={overdueCount} icon={AlarmClockIcon} highlight={overdueCount > 0} />
      </StatGrid>

      <div className="flex flex-wrap gap-2">
        <Link href="/hr/training/assignments" className="ba-pill" data-active={!params.status}>
           {t("all")}
        </Link>
        {["ASSIGNED", "IN_PROGRESS", "COMPLETED", "OVERDUE", "CANCELLED"].map((s) => (
          <Link key={s} href={`/hr/training/assignments?status=${s}`} className="ba-pill" data-active={params.status === s}>
            {getStatusLabel(s, locale)}
          </Link>
        ))}
      </div>

      <Card className="border-border">
        {assignments.length === 0 ? (
          <EmptyState title={t("noTrainingAssignments")} description={t("noTrainingAssignmentsDesc")} icon={GraduationCap} />
        ) : (
          <div className="divide-y divide-border/60">
            {assignments.map((a) => (
              <Link key={a.id} href={`/hr/training/assignments/${a.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-muted/20 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                    <GraduationCap className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground">{a.employee.fullName}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.course.title} · {a.dueDate ? `${t("due")} ${new Date(a.dueDate).toLocaleDateString(dateLocale(locale))}` : t("noDueDate")}
                      {a.score !== null ? ` · ${t("score")}: ${a.score}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={a.status === "COMPLETED" ? "default" : "outline"} className={`text-xs ${statusColor(a.status)}`}>{getStatusLabel(a.status, locale)}</Badge>
                  <Eye className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

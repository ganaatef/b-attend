import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getRolePermissions, type HrPermission } from "@/lib/hr/permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { markTrainingInProgressAction, markTrainingCompletedAction, cancelTrainingAssignmentAction } from "../../../actions";
import { GraduationCap } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { displayTrainingCategory, dateLocale } from "@/lib/locale-display";
import { PageHeader } from "@/components/app/PageHeader";
import { GraduationCap as PageIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function AssignmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "EMPLOYEE") return <NoAccess />;
  const { id } = await params;
  const tid = session.tenantId;
  const t = await getTranslations("hrTraining");
  const locale = await getLocale();

  const assignment = await db.trainingAssignment.findFirst({
    where: { id, companyId: tid },
    include: {
      employee: { select: { id: true, fullName: true, employeeCode: true, branch: { select: { name: true } } } },
      course: true,
    },
  });
  if (!assignment) notFound();

  const canManage = hasPerm(session.role, "MANAGE_TRAINING");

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
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <Link href="/hr/training/assignments" className="text-xs text-muted-foreground hover:text-foreground">← {t("trainingAssignments")}</Link>
        <div className="mt-1 flex items-center justify-between">
          <PageHeader
            title={t("trainingAssignment")}
            description={<>{assignment.employee.fullName} ({assignment.employee.employeeCode})</>}
            icon={PageIcon}
          />
          <Badge variant={assignment.status === "COMPLETED" ? "default" : "outline"} className={`text-xs ${statusColor(assignment.status)}`}>{getStatusLabel(assignment.status, locale)}</Badge>
        </div>
      </div>

      <div className="ba-stagger grid gap-4 sm:grid-cols-2">
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("employee")}</p>
          <p className="text-sm font-semibold text-foreground">{assignment.employee.fullName} ({assignment.employee.employeeCode})</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("branch")}</p>
          <p className="text-sm font-semibold text-foreground">{assignment.employee.branch?.name ?? "—"}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("course")}</p>
          <p className="text-sm font-semibold text-foreground">{assignment.course.title} ({displayTrainingCategory(assignment.course.category, locale)})</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("category")}</p>
          <p className="text-sm font-semibold text-foreground">{displayTrainingCategory(assignment.course.category, locale)}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("assignedDate")}</p>
          <p className="text-sm font-semibold text-foreground">{new Date(assignment.assignedAt).toLocaleDateString(dateLocale(locale))}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("dueDate")}</p>
          <p className="text-sm font-semibold text-foreground">{assignment.dueDate ? new Date(assignment.dueDate).toLocaleDateString(dateLocale(locale)) : t("noDueDate")}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("score")}</p>
          <p className="text-sm font-semibold text-foreground">{assignment.score !== null ? `${assignment.score}%` : "—"}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-xs text-muted-foreground">{t("completedAt")}</p>
          <p className="text-sm font-semibold text-foreground">{assignment.completedAt ? new Date(assignment.completedAt).toLocaleDateString(dateLocale(locale)) : "—"}</p>
        </Card>
      </div>

      {assignment.notes && (
        <Card className="border-border">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{t("notes")}</CardTitle></CardHeader>
          <CardContent><p className="text-sm text-muted-foreground whitespace-pre-wrap">{assignment.notes}</p></CardContent>
        </Card>
      )}

      {canManage && (assignment.status === "ASSIGNED" || assignment.status === "IN_PROGRESS") && (
        <Card className="border-border">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold text-foreground">{t("actions")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {assignment.status === "ASSIGNED" && (
              <form action={async () => {
                "use server";
                await markTrainingInProgressAction(assignment.id);
              }}>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted/40">
                  {t("markInProgress")}
                </button>
              </form>
            )}

            {(assignment.status === "ASSIGNED" || assignment.status === "IN_PROGRESS") && (
              <form action={async (formData: FormData) => {
                "use server";
                const score = formData.get("score") ? Number(formData.get("score")) : undefined;
                await markTrainingCompletedAction(assignment.id, score);
              }} className="flex items-end gap-2">
                <div className="space-y-1.5">
                  <label className="text-xs text-muted-foreground">{t("scorePercent")}</label>
                  <input name="score" type="number" min="0" max="100" placeholder={t("optional")} className="flex h-9 w-32 rounded-lg border border-input bg-card px-3 text-sm" />
                </div>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-brand-success px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-success/90">
                  {t("markCompleted")}
                </button>
              </form>
            )}

            <form action={async () => {
              "use server";
              await cancelTrainingAssignmentAction(assignment.id);
            }}>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/5">
                  {t("cancel")}
              </button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

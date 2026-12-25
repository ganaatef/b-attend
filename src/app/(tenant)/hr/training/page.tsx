import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { canUseHrFeature } from "@/lib/hr/feature-gates";
import { getRolePermissions, type HrPermission, getManagedBranchIds } from "@/lib/hr/permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GraduationCap, BookOpen, Plus, AlertTriangle, CheckCircle2, Clock, Eye, Lock } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { getStatusLabel } from "@/lib/status-labels";
import { displayTrainingCategory, dateLocale } from "@/lib/locale-display";
import { PageHeader } from "@/components/app/PageHeader";
import { GraduationCap as PageIcon } from "lucide-react";
import { StatCard, StatGrid } from "@/components/app/StatCard";
import { Activity as ActivityIcon, AlarmClock as AlarmClockIcon, BookOpen as BookOpenIcon, CheckCircle2 as CheckCircle2Icon, Layers as LayersIcon } from "lucide-react";
import { NoAccess } from "@/components/ui-empty/NoAccess";

export const dynamic = "force-dynamic";

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function TrainingPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return <NoAccess />;
  if (session.role === "EMPLOYEE") return <NoAccess />;
  const tid = session.tenantId;
  const t = await getTranslations("hrTraining");
  const locale = await getLocale();

  const featureCheck = await canUseHrFeature(tid, "hr_training");
  if (!featureCheck.allowed) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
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

  const { tab } = await searchParams;
  const canManage = hasPerm(session.role, "MANAGE_TRAINING");

  const isBranchManager = session.role === "BRANCH_MANAGER";
  const managedBranchIds = isBranchManager ? await getManagedBranchIds(session.sub, tid) : [];
  const branchFilter = isBranchManager && managedBranchIds.length > 0
    ? { employee: { branchId: { in: managedBranchIds } } }
    : {};

  const [courses, assignments] = await Promise.all([
    db.trainingCourse.findMany({ where: { companyId: tid }, orderBy: { createdAt: "desc" } }),
    db.trainingAssignment.findMany({
      where: { companyId: tid, ...branchFilter },
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        course: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const totalCourses = courses.length;
  const activeCourses = courses.filter((c) => c.active).length;
  const totalAssignments = assignments.length;
  const completedAssignments = assignments.filter((a) => a.status === "COMPLETED").length;
  const overdueAssignments = assignments.filter((a) => a.status === "OVERDUE").length;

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
        title={t("title")}
        description={<>{t("totalCourses")}: {totalCourses} · {t("totalAssignments")}: {totalAssignments} · {t("overdueCount", { count: overdueAssignments })}</>}
        icon={PageIcon}
        actions={
          <>
            {canManage && (
              <div className="flex flex-wrap items-center gap-2">
                <Link href="/hr/training/courses/new" className="ba-action ba-action--ghost">
                  <Plus className="h-3.5 w-3.5" /> {t("newCourse")}
                </Link>
                <Link href="/hr/training/assignments/new" className="ba-action">
                  <Plus className="h-3.5 w-3.5" /> {t("assignTraining")}
                </Link>
              </div>
            )}
          </>
        }
      />

      <StatGrid columns={5}>
        <StatCard label={t("totalCourses")} value={totalCourses} icon={BookOpenIcon} />
        <StatCard label={t("activeCourses")} value={activeCourses} icon={ActivityIcon} />
        <StatCard label={t("totalAssignments")} value={totalAssignments} icon={LayersIcon} />
        <StatCard label={t("completed")} value={completedAssignments} icon={CheckCircle2Icon} />
        <StatCard label={t("overdue")} value={overdueAssignments} icon={AlarmClockIcon} highlight={overdueAssignments > 0} />
      </StatGrid>

      <Tabs defaultValue={tab || "courses"} className="space-y-4">
        <TabsList>
          <TabsTrigger value="courses">{t("coursesTab")}</TabsTrigger>
          <TabsTrigger value="assignments">{t("assignmentsTab")}</TabsTrigger>
        </TabsList>

        <TabsContent value="courses">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-foreground">{t("trainingCourses")}</CardTitle>
                {canManage && (
                  <Link href="/hr/training/courses" className="ba-action ba-action--ghost">
                    {t("viewAll")}
                  </Link>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {courses.length === 0 ? (
                <EmptyState title={t("noTrainingCourses")} description={t("noTrainingCoursesDesc")} icon={BookOpen} />
              ) : (
                <div className="divide-y divide-border/60">
                  {courses.slice(0, 10).map((c) => (
                    <Link key={c.id} href={`/hr/training/courses/${c.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-muted/20 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                          <GraduationCap className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{c.title}</p>
                          <p className="text-xs text-muted-foreground">{displayTrainingCategory(c.category, locale)}{c.requiredForJobTitle ? ` · ${t("requiredFor")} ${c.requiredForJobTitle}` : ""}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={c.active ? "default" : "outline"} className="text-xs">{c.active ? t("active") : t("inactive")}</Badge>
                        <Eye className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="assignments">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-foreground">{t("trainingAssignments")}</CardTitle>
                <Link href="/hr/training/assignments" className="ba-action ba-action--ghost">
                  {t("viewAll")}
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {assignments.length === 0 ? (
                <EmptyState title={t("noTrainingAssignments")} description={t("noTrainingAssignmentsDesc")} icon={GraduationCap} />
              ) : (
                <div className="divide-y divide-border/60">
                  {assignments.slice(0, 10).map((a) => (
                    <Link key={a.id} href={`/hr/training/assignments/${a.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-muted/20 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                          <GraduationCap className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">{a.employee.fullName}</p>
                          <p className="text-xs text-muted-foreground">
                            {a.course.title} · {a.dueDate ? `${t("due")} ${new Date(a.dueDate).toLocaleDateString(dateLocale(locale))}` : t("noDueDate")}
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
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

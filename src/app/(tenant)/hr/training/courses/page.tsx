import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { getRolePermissions, type HrPermission } from "@/lib/hr/permissions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-empty/EmptyState";
import { GraduationCap, Plus, Eye } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { displayTrainingCategory } from "@/lib/locale-display";
import { PageHeader } from "@/components/app/PageHeader";
import { GraduationCap as PageIcon } from "lucide-react";

export const dynamic = "force-dynamic";

function hasPerm(role: string, perm: HrPermission): boolean {
  return getRolePermissions(role).includes(perm);
}

export default async function CoursesPage({ searchParams }: { searchParams: Promise<{ category?: string; active?: string }> }) {
  const session = await getSession();
  if (!session?.tenantId || session.kind !== "tenant") return null;
  if (session.role === "EMPLOYEE") return null;
  const tid = session.tenantId;
  const t = await getTranslations("hrTraining");
  const locale = await getLocale();
  const params = await searchParams;
  const canManage = hasPerm(session.role, "MANAGE_TRAINING");

  const where: any = { companyId: tid };
  if (params.category) where.category = params.category;
  if (params.active !== undefined && params.active !== "") where.active = params.active === "true";

  const courses = await db.trainingCourse.findMany({ where, orderBy: { createdAt: "desc" } });

  const totalCourses = await db.trainingCourse.count({ where: { companyId: tid } });
  const activeCourses = await db.trainingCourse.count({ where: { companyId: tid, active: true } });
  const inactiveCourses = totalCourses - activeCourses;


  const categories = ["FOOD_SAFETY", "CUSTOMER_SERVICE", "CASHIER", "KITCHEN", "CLEANLINESS", "SAFETY", "ONBOARDING", "MANAGEMENT", "OTHER"];

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title={t("trainingCourses")}
        description={<>{totalCourses} {t("totalCourses")} · {activeCourses} {t("activeCourses")} · {inactiveCourses} {t("inactive")}</>}
        icon={PageIcon}
        actions={
          <>
            {canManage && (
              <Link href="/hr/training/courses/new" className="ba-action">
                <Plus className="h-3.5 w-3.5" /> {t("newCourse")}
              </Link>
            )}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border-border p-4">
          <p className="text-2xl font-bold text-foreground">{totalCourses}</p>
          <p className="text-xs text-muted-foreground">{t("totalCourses")}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-2xl font-bold text-foreground">{activeCourses}</p>
          <p className="text-xs text-muted-foreground">{t("activeCourses")}</p>
        </Card>
        <Card className="border-border p-4">
          <p className="text-2xl font-bold text-foreground">{inactiveCourses}</p>
          <p className="text-xs text-muted-foreground">{t("inactive")}</p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href="/hr/training/courses" className="ba-pill" data-active={!params.category && params.active === undefined}>
           {t("all")}
        </Link>
        {categories.map((cat) => (
          <Link key={cat} href={`/hr/training/courses?category=${cat}`} className="ba-pill" data-active={params.category === cat}>
            {displayTrainingCategory(cat, locale)}
          </Link>
        ))}
        <Link href="/hr/training/courses?active=true" className="ba-pill" data-active={params.active === "true"}>
          {t("active")}
        </Link>
        <Link href="/hr/training/courses?active=false" className="ba-pill" data-active={params.active === "false"}>
          {t("inactive")}
        </Link>
      </div>

      <Card className="border-border">
        {courses.length === 0 ? (
          <EmptyState title={t("noTrainingCourses")} description={t("noTrainingCoursesDesc")} icon={GraduationCap} />
        ) : (
          <div className="divide-y divide-border/60">
            {courses.map((c) => (
              <Link key={c.id} href={`/hr/training/courses/${c.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-muted/20 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                    <GraduationCap className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground">{c.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {displayTrainingCategory(c.category, locale)}
                      {c.requiredForJobTitle ? ` · ${t("requiredFor")} ${c.requiredForJobTitle}` : ""}
                      {c.validityMonths ? ` · ${t("monthsValidity", { n: c.validityMonths })}` : ""}
                    </p>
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
      </Card>
    </div>
  );
}

/** /tasks/projects — projects with their progress; start or close one. */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { FolderKanban } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { listProjects } from "@/lib/tasks/projects";
import { PageHeader } from "@/components/app/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { formatDayKey } from "@/lib/time/tenant-time";
import { closeProjectAction, createProjectAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const result = await listProjects({ companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email });
  if (!result) return <NoAccess />;
  const [t, locale] = await Promise.all([getTranslations("tasks"), getLocale()]);
  const lc = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={t("projectsLink")} description={t("projectsHint")} icon={FolderKanban} back={{ href: "/tasks", label: t("title") }} />
      {result.canManage && (
        <Card><CardContent className="pt-5">
          <form action={createProjectAction} className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]">
            <div><Label htmlFor="name">{t("projectName")}</Label><Input id="name" name="name" required minLength={2} maxLength={120} placeholder={t("projectNameHint")} /></div>
            <div><Label htmlFor="dueOn">{t("projectDue")}</Label><Input id="dueOn" name="dueOn" type="date" dir="ltr" /></div>
            <Button type="submit">{t("projectAdd")}</Button>
          </form>
        </CardContent></Card>
      )}
      {result.projects.length === 0 ? <p className="rounded-2xl border border-border bg-card px-4 py-10 text-center text-sm text-muted-foreground">{t("projectsEmpty")}</p> : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {result.projects.map((p) => {
            const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="min-w-[14rem] flex-1 space-y-2">
                  <Link href={`/tasks?project=${p.id}&view=board&closed=1`} className={`text-base font-bold hover:text-[#1565c0] ${p.closedAt ? "text-muted-foreground" : "text-foreground"}`}>{p.name}{p.closedAt ? ` (${t("projectClosed")})` : ""}</Link>
                  <div className="h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${pct}%`}><div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} /></div>
                  <p className="text-xs text-muted-foreground">{t("projectProgress", { done: p.done, total: p.total })}{p.dueOn ? ` · ${t("projectBy", { date: formatDayKey(p.dueOn, lc, { day: "numeric", month: "long", year: "numeric" }) })}` : ""}{p.overdue > 0 ? <span className="font-semibold text-destructive"> · {t("projectLate", { count: p.overdue })}</span> : null}</p>
                </div>
                {result.canManage && p.mine && (
                  <div className="flex gap-2">
                    {!p.closedAt && <Link href={`/tasks/new?project=${p.id}`} className="ba-action">{t("newTask")}</Link>}
                    <form action={closeProjectAction}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="closed" value={p.closedAt ? "" : "1"} /><button type="submit" className="ba-action ba-action--ghost">{t(p.closedAt ? "projectReopen" : "projectClose")}</button></form>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

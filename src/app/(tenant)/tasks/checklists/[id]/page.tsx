/** /tasks/checklists/[id] — one employee's checklist: today, the last two weeks, and changes. */
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckCheck, CheckCircle2, Circle } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { listChecklists } from "@/lib/tasks/checklists";
import { dayKeyFromYmd } from "@/lib/time/tenant-time";
import { PageHeader } from "@/components/app/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { checklistActiveAction } from "../../actions";
import { ChecklistForm } from "../ChecklistForm";

export const dynamic = "force-dynamic";

export default async function ChecklistPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const [t, locale, { id }] = await Promise.all([getTranslations("tasks"), getLocale(), params]);
  const c = (await listChecklists({ companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email }, { id }))?.[0];
  if (!c) notFound();
  const day = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={locale === "ar" ? c.employee.name : c.employee.nameEn} description={c.title} icon={CheckCheck}>
        <form action={checklistActiveAction}>
          <input type="hidden" name="id" value={c.id} />
          <input type="hidden" name="active" value={c.active ? "false" : "true"} />
          <button type="submit" className="h-9 rounded-md border border-border bg-card px-3 text-sm font-semibold hover:bg-muted">{c.active ? t("checklistStop") : t("checklistResume")}</button>
        </form>
      </PageHeader>
      {c.active && c.lastError && <p role="alert" className="text-sm text-destructive">{t.has(`error_${c.lastError}` as never) ? t(`error_${c.lastError}` as never) : t("error_GENERIC")}</p>}
      <Card><CardContent className="pt-5">
        <h2 className="mb-2 text-base font-bold">{t("checklistToday")}</h2>
        {c.today ? (
          <ul className="space-y-1.5">
            {c.today.items.map((i, n) => (
              <li key={n} className="flex items-center gap-2 text-sm">
                {i.done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" /> : <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />}
                <span className={i.done ? "text-muted-foreground" : "text-foreground"}>{i.label}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">{c.active ? t("checklistNoToday") : t("checklistStopped")}</p>}
      </CardContent></Card>
      <Card><CardContent className="pt-5">
        <h2 className="mb-2 text-base font-bold">{t("checklistHistory")}</h2>
        {c.history.length === 0 && <p className="text-sm text-muted-foreground">{t("checklistNoHistory")}</p>}
        <ul className="divide-y divide-border/60">
          {c.history.map((h) => (
            <li key={h.ymd} className="py-2 text-sm">
              <div className="flex justify-between gap-3">
                <span className="font-medium">{day.format(dayKeyFromYmd(h.ymd))}</span>
                <span className={`tabular-nums ${h.state === "DONE" ? "text-green-700" : "text-destructive"}`}>{h.done}/{h.total}</span>
              </div>
              {h.done < h.total && <p className="text-xs text-muted-foreground">{t("checklistNotDone", { items: h.items.filter((i) => !i.done).map((i) => i.label).join(locale === "ar" ? "، " : ", ") })}</p>}
            </li>
          ))}
        </ul>
      </CardContent></Card>
      <Card><CardContent className="pt-5">
        <h2 className="mb-3 text-base font-bold">{t("checklistEdit")}</h2>
        <ChecklistForm key={`${c.title}|${c.items.join("|")}`} checklist={{ id: c.id, title: c.title, items: c.items, weekdays: c.weekdays, dueTime: c.dueTime }} />
      </CardContent></Card>
    </div>
  );
}

/** /print/task/[id] — one task's report (brief, checklist, reports with photos, decisions) as PDF. */
import { getLocale, getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth/session";
import { getTask } from "@/lib/tasks/service";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/utils";
import { NoAccess } from "@/components/ui-empty/NoAccess";
import { PrintRows, PrintShell } from "@/components/print/PrintShell";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("tasks");
  return { title: t("taskDocTitle"), robots: { index: false } };
}

export default async function PrintTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return <NoAccess />;
  const detail = await getTask({ companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email }, (await params).id);
  if (!detail) return <NoAccess />;
  const t = await getTranslations("tasks");
  const tp = await getTranslations("print");
  const locale = await getLocale();
  const lc = locale === "ar" ? "ar-EG" : "en-GB";
  const timeZone = await getCompanyTimeZone(session.tenantId);
  const tenant = await db.tenant.findUnique({ where: { id: session.tenantId }, select: { name: true } });
  const { task, names } = detail;
  const when = (d: Date | null) => (d ? formatDateTime(d, lc, timeZone) : "—");
  const image = (a: { id: string; fileName: string; mimeType: string }) =>
    a.mimeType.startsWith("image/")
      ? <img key={a.id} src={`/api/attachments/${a.id}`} alt={a.fileName} className="h-40 w-auto rounded border border-neutral-300 object-contain" />
      : <span key={a.id} className="text-xs text-neutral-600">📎 {a.fileName}</span>;

  return (
    <PrintShell locale={locale} companyName={tenant?.name ?? ""} title={t("taskDocTitle")} subtitle={task.title} printLabel={tp("download")} printHint={tp("downloadHint")}>
      <section className="mb-4 grid grid-cols-2 gap-x-8 rounded-lg border border-neutral-200 p-3">
        <PrintRows rows={[
          [t("assignee"), `${(locale === "ar" && task.assignee.arabicName) || task.assignee.fullName} #${task.assignee.employeeCode}`],
          [t("division"), task.assignee.division?.name ?? "—"],
          [t("branch"), task.assignee.branch?.name ?? "—"],
          [t("department"), task.assignee.department?.name ?? "—"],
        ]} />
        <PrintRows rows={[
          [t("filterStatus"), t(`status_${task.status}` as never)],
          [t("priority"), t(`priority_${task.priority}` as never)],
          [t("due"), when(task.dueAt)],
          [t("assignedBy", { name: "" }).replace(/[:：]?\s*$/, ""), names[task.createdByUserId] ?? "—"],
        ]} />
      </section>
      {task.description && <p className="mb-4 whitespace-pre-wrap text-sm">{task.description}</p>}
      {task.files.length > 0 && <div className="mb-4 flex flex-wrap gap-2">{task.files.map((f) => image(f.attachment))}</div>}
      {task.checklist.length > 0 && (
        <section className="mb-4">
          <h2 className="mb-1 text-sm font-bold">{t("checklistProgress", { done: task.checklist.filter((i) => i.done).length, total: task.checklist.length })}</h2>
          <ul className="space-y-0.5 text-sm">{task.checklist.map((item) => <li key={item.id}>{item.done ? "☑" : "☐"} {item.label}</li>)}</ul>
        </section>
      )}
      <h2 className="mb-2 text-sm font-bold">{t("history")}</h2>
      <ol className="space-y-3">
        {task.events.filter((e) => e.type !== "CHECKLIST").map((event) => (
          <li key={event.id} className="break-inside-avoid border-s-2 border-neutral-300 ps-3">
            <p className="text-sm"><b>{event.actorUserId ? names[event.actorUserId] ?? t("someone") : t("system")}</b> {t(`event_${event.type}` as never)}{event.outcome ? ` — ${t(`outcome_${event.outcome}` as never)}` : ""}</p>
            {event.comment && <p className="whitespace-pre-wrap text-sm text-neutral-800">{event.comment}</p>}
            {event.files.length > 0 && <div className="mt-1 flex flex-wrap gap-2">{event.files.map((f) => image(f.attachment))}</div>}
            <p className="text-xs text-neutral-500">{when(event.createdAt)}</p>
          </li>
        ))}
      </ol>
    </PrintShell>
  );
}

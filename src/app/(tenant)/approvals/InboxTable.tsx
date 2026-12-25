"use client";

/** Requests waiting for a decision: search, filter by kind, approve or reject one or many. */
import Link from "next/link";
import { createPortal } from "react-dom";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { INBOX_BATCH_LIMIT, inboxKey, type InboxFailure } from "@/lib/approvals/inbox-batch";
import { useTranslations } from "next-intl";
import { Check, FileText, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { decideInboxAction, type InboxDecision } from "./actions";

export type InboxRow = {
  id: string; kind: InboxDecision["kind"]; employeeId: string; name: string; code: string; place: string;
  date: string | null; created: string; clockIn: string | null; clockOut: string | null; minutes: number | null; days: number | null;
  amount: string | null; leaveType: string | null; other: string | null; reason: string | null; documentId: string | null;
  step: number | null; firstApprover: string | null; href: string | null;
  /** LEAVE: days inside it on which they clocked in. */
  worked: string | null;
  invalidClockFix?: boolean;
};

const KINDS = ["OVERTIME", "CLOCK_FIX", "LEAVE", "MISSION", "ADVANCE", "SWAP", "DEVICE"] as const;

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0][0]} ${parts[1][0]}` : name.slice(0, 1);
}

export function InboxTable({ rows }: { rows: InboxRow[] }) {
  const t = useTranslations("approvals");
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<string>("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [rejecting, setRejecting] = useState<InboxRow[] | null>(null);
  const [confirming, setConfirming] = useState<InboxRow[] | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [pending, start] = useTransition();
  const [failures, setFailures] = useState<Array<InboxFailure & { name: string }>>([]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => (!kind || r.kind === kind) && (!q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)));
  }, [rows, query, kind]);
  // Only what is on screen can be decided together.
  const chosen = visible.filter((r) => selected.has(inboxKey(r)));
  const all = visible.length > 0 && visible.slice(0, INBOX_BATCH_LIMIT).every(r => selected.has(inboxKey(r)));
  const reasonText = (code: string) => t.has(`fail_${code}` as never) ? t(`fail_${code}` as never) : t("fail_UNEXPECTED");

  const decide = (items: InboxRow[], approve: boolean, notes?: string, workedConfirmed = false) => start(async () => {
    setMessage(null);
    setFailures([]);
    if (items.length > INBOX_BATCH_LIMIT) {
      setMessage({ text: t("batchLimit", { count: INBOX_BATCH_LIMIT }), bad: true });
      return;
    }
    try {
      const result = await decideInboxAction(items.map(({ id, kind: k }) => ({ id, kind: k })), approve, notes, workedConfirmed);
      setMessage({ text: result.failed.length === 0 ? t("decidedOk", { count: result.ok }) : t("decidedSome", { ok: result.ok, failed: result.failed.length }), bad: result.failed.length > 0 });
      setFailures(result.failed.map(f => ({ ...f, name: items.find(r => inboxKey(r) === inboxKey(f))?.name ?? "" })));
      setSelected(new Set(result.failed.map(inboxKey)));
      setRejecting(null);
      setConfirming(null);
      setReason("");
      router.refresh();
    } catch {
      // A response may have been lost after a decision committed. Refresh the
      // inbox, rather than telling the manager nothing was saved or auto-retrying.
      setMessage({ text: t("decisionUnconfirmed"), bad: true });
      setRejecting(null);
      setConfirming(null);
      router.refresh();
    }
  });
  /** Leave over days they worked is confirmed first. */
  const approve = (items: InboxRow[]) => (items.some((r) => r.worked) ? setConfirming(items) : decide(items, true));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[15rem] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input value={query} onChange={(e) => { setQuery(e.target.value); setSelected(new Set()); }} placeholder={t("searchInbox")} aria-label={t("searchInbox")} className="ps-9" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="ba-pill" data-active={!kind} onClick={() => { setKind(""); setSelected(new Set()); }}>{t("all")} · {rows.length}</button>
          {KINDS.map((k) => {
            const count = rows.filter((r) => r.kind === k).length;
            return count > 0 ? <button key={k} type="button" className="ba-pill" data-active={kind === k} onClick={() => { setKind(k); setSelected(new Set()); }}>{t(`kind_${k}`)} · {count}</button> : null;
          })}
        </div>
      </div>
      {message && <p role="status" className={`rounded-lg px-3 py-2 text-sm font-medium ${message.bad ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-800"}`}>{message.text}</p>}
      {pending && <p role="status" className="text-sm text-muted-foreground">{t("decisionWorking")}</p>}
      {failures.length > 0 && <ul className="space-y-1 rounded-lg border border-amber-300 px-3 py-2 text-sm" role="alert">{failures.map((f, i) => <li key={`${inboxKey(f)}:${i}`}><span className="font-semibold">{f.name} · {t(`kind_${f.kind}`)}</span>: {reasonText(f.error)}</li>)}</ul>}
      {chosen.length > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl bg-[#0b2545] px-4 py-2.5 text-white shadow-lg">
          <span className="flex-1 text-sm font-semibold">{t("selectedCount", { count: chosen.length })}</span>
          <Button size="sm" disabled={pending} onClick={() => approve(chosen)} className="bg-emerald-600 text-white hover:bg-emerald-700"><Check className="h-4 w-4" />{t("approveSelected")}</Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => setRejecting(chosen)} className="border-white/40 bg-transparent text-white hover:bg-white/10"><X className="h-4 w-4" />{t("rejectSelected")}</Button>
        </div>
      )}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {visible.length === 0 ? <p className="px-4 py-12 text-center text-sm text-muted-foreground">{rows.length === 0 ? t("inboxClear") : t("noMatch")}</p> : (
          <>
            <label className="flex items-center gap-3 border-b border-border bg-muted/40 px-4 py-2.5 text-sm text-muted-foreground">
              <input type="checkbox" checked={all} disabled={pending} onChange={() => { setSelected(all ? new Set() : new Set(visible.slice(0, INBOX_BATCH_LIMIT).map(inboxKey))); if (!all && visible.length > INBOX_BATCH_LIMIT) setMessage({ text: t("batchLimit", { count: INBOX_BATCH_LIMIT }), bad: true }); }} className="h-4 w-4 accent-[#1565c0]" />{visible.length > INBOX_BATCH_LIMIT ? t("selectFirst", { count: INBOX_BATCH_LIMIT }) : t("selectAll")}
            </label>
            <ul className="divide-y divide-border">
              {visible.map((r) => (
                <li key={inboxKey(r)} className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-4 transition-colors lg:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.3fr)_12rem] ${selected.has(inboxKey(r)) ? "bg-[#1565c0]/[0.05]" : "hover:bg-muted/30"}`}>
                  <input type="checkbox" aria-label={r.name} checked={selected.has(inboxKey(r))} disabled={pending} onChange={() => { const key = inboxKey(r); if (!selected.has(key) && chosen.length >= INBOX_BATCH_LIMIT) { setMessage({ text: t("batchLimit", { count: INBOX_BATCH_LIMIT }), bad: true }); return; } setSelected(current => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; }); }} className="h-4 w-4 accent-[#1565c0]" />
                  <div className="flex min-w-0 items-center gap-3">
                    <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0b2545] text-sm font-bold text-white">{initials(r.name)}</span>
                    <div className="min-w-0">
                      <Link href={`/employees/${r.employeeId}`} className="block truncate font-bold text-foreground hover:text-[#1565c0]">{r.name} <span className="text-xs font-medium text-muted-foreground">#{r.code}</span></Link>
                      <p className="truncate text-xs text-muted-foreground">{r.place}</p>
                    </div>
                  </div>
                  <div className="order-last col-span-3 min-w-0 lg:order-none lg:col-span-1">
                    <p className="font-bold text-foreground">
                      {r.kind === "OVERTIME" ? t("hoursMinutes", { hours: Math.floor((r.minutes ?? 0) / 60), minutes: (r.minutes ?? 0) % 60 }) : r.kind === "LEAVE" ? t("leaveDays", { days: r.days ?? 0 }) : r.kind === "ADVANCE" ? r.amount : t(`kind_${r.kind}`)}
                    </p>
                    <p className="text-xs text-muted-foreground">{r.kind === "LEAVE" ? r.leaveType : t(`kind_${r.kind}`)}{r.date ? ` · ${r.date}` : ""}</p>
                    <p className="text-xs text-muted-foreground">{t("askedOn", { date: r.created })}</p>
                  </div>
                  <div className="order-last col-span-3 min-w-0 lg:order-none lg:col-span-1">
                    {r.clockIn || r.clockOut ? (
                      <div className="flex gap-6">
                        <div><p className="text-xs text-muted-foreground">{t("clockInLabel")}</p><p className="font-semibold tabular-nums text-foreground">{r.clockIn ?? "—"}</p></div>
                        <div><p className="text-xs text-muted-foreground">{t("clockOutLabel")}</p><p className={`font-semibold tabular-nums ${r.kind === "CLOCK_FIX" ? "text-amber-700" : "text-emerald-700"}`}>{r.clockOut ?? "—"}</p></div>
                      </div>
                    ) : r.other ? <p className="text-sm text-foreground">{r.other}</p> : null}
                    {r.invalidClockFix && <p role="alert" className="text-xs font-semibold text-amber-800">{t("fail_CLOCK_FIX_INVALID")}</p>}
                    {r.reason && <p className="truncate text-xs text-muted-foreground" title={r.reason}>{r.reason}</p>}
                    {r.worked && <p className="text-xs font-semibold text-amber-800 dark:text-amber-200">{t("workedDays", { days: r.worked })}</p>}
                    {r.step === 2 && <p className="text-xs font-semibold text-amber-700">{t("stepTwo", { name: r.firstApprover ?? "—" })}</p>}
                    {r.documentId && <a href={`/api/attachments/${r.documentId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#1565c0]"><FileText className="h-3.5 w-3.5" />{t("viewDocument")}</a>}
                  </div>
                  <div className="flex items-center gap-1.5 justify-self-end">
                    {r.href && <Link href={r.href} className="hidden px-2 text-sm font-semibold text-[#1565c0] hover:underline sm:block">{t("open")}</Link>}
                    <button type="button" disabled={pending || r.invalidClockFix} onClick={() => approve([r])} aria-label={`${t("approve")} ${r.name}`} title={t("approve")} className="flex h-10 w-10 items-center justify-center rounded-lg text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"><Check className="h-5 w-5" /></button>
                    <button type="button" disabled={pending} onClick={() => setRejecting([r])} aria-label={`${t("reject")} ${r.name}`} title={t("reject")} className="flex h-10 w-10 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-50"><X className="h-5 w-5" /></button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {confirming && createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={t("workedTitle")}>
          <div className="max-h-[calc(100dvh_-_2rem)] w-full max-w-md space-y-3 overflow-y-auto overscroll-contain rounded-2xl bg-card p-5 shadow-xl">
            <p className="text-lg font-bold text-foreground">{t("workedTitle")}</p>
            <ul className="space-y-1 text-sm text-foreground">{confirming.filter((r) => r.worked).map((r) => <li key={r.id}><span className="font-semibold">{r.name}</span>: {r.worked}</li>)}</ul>
            <p className="text-sm text-muted-foreground">{t("workedBody")}</p>
            <div className="flex justify-end gap-2">
              <Button autoFocus variant="outline" disabled={pending} onClick={() => setConfirming(null)}>{t("back")}</Button>
              <Button disabled={pending} onClick={() => decide(confirming, true, undefined, true)}>{t("workedConfirm")}</Button>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {rejecting && createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={t("rejectTitle", { count: rejecting.length })}>
          <div className="max-h-[calc(100dvh_-_2rem)] w-full max-w-md space-y-3 overflow-y-auto overscroll-contain rounded-2xl bg-card p-5 shadow-xl">
            <p className="text-lg font-bold text-foreground">{t("rejectTitle", { count: rejecting.length })}</p>
            <Textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} placeholder={t("rejectReasonHint")} aria-label={t("rejectReasonHint")} />
            {reason.trim().length < 3 && <p className="text-xs text-muted-foreground">{t("reasonMinimum")}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={pending} onClick={() => setRejecting(null)}>{t("back")}</Button>
              <Button variant="destructive" disabled={pending || reason.trim().length < 3} onClick={() => decide(rejecting, false, reason)}>{t("reject")}</Button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { AccountResult } from "@/lib/employees/accounts";
import { openAccountsAction } from "./actions";

/** Same as ACCOUNT_BATCH on the server. */
const ROUND = 40;
/** What an employee types to sign in: 010… for Egypt, the full number elsewhere. */
const local = (phone: string) => (phone.startsWith("+20") ? `0${phone.slice(3)}` : phone);

/**
 * Opens accounts in rounds with a progress bar, then offers the list of
 * passwords as an Excel file. They cannot be shown again, only replaced.
 */
export function OpenAccounts({ ids, label, auto = false, outline = false }: { ids: string[]; label: string; auto?: boolean; outline?: boolean }) {
  const t = useTranslations("staffAccounts");
  const [results, setResults] = useState<AccountResult[]>([]);
  const [state, setState] = useState<"idle" | "running" | "stopped" | "done">("idle");
  const [saved, setSaved] = useState(false);
  const started = useRef(false);
  const opened = results.filter((r) => r.ok);
  const skipped = results.filter((r) => !r.ok);

  // The passwords live only on this page until the file is downloaded.
  useEffect(() => {
    if (state === "idle" || (state === "done" && (saved || opened.length === 0))) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state, saved, opened.length]);

  async function run() {
    setState("running");
    const handled = new Set(results.map((r) => r.id));
    const left = ids.filter((id) => !handled.has(id));
    for (let i = 0; i < left.length; i += ROUND) {
      const answer = await openAccountsAction(left.slice(i, i + ROUND)).catch(() => null);
      if (!answer?.ok) return setState("stopped");
      setResults((before) => [...before, ...answer.results]);
    }
    setState("done");
  }

  useEffect(() => {
    if (!auto || started.current || ids.length === 0) return;
    started.current = true;
    void run();
    // Once, when the page asks for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  async function download() {
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(t("sheet"), { views: [{ rightToLeft: document.documentElement.dir === "rtl", state: "frozen", ySplit: 1 }] });
    ws.columns = [t("colCode"), t("colName"), t("colBranch"), t("colPhone"), t("colPassword"), t("colMessage")].map((header, i) => ({ header, width: [12, 28, 20, 16, 16, 90][i], style: { numFmt: "@" } }));
    ws.getRow(1).font = { bold: true };
    for (const r of results) if (r.ok) ws.addRow([r.code, r.name, r.branch, local(r.phone), r.password, t("message", { name: r.name, phone: local(r.phone), password: r.password, iphone: `${window.location.origin}/app` })]);
    ws.autoFilter = "A1:F1";
    if (skipped.length) {
      const rest = wb.addWorksheet(t("sheetSkipped"), { views: [{ rightToLeft: document.documentElement.dir === "rtl" }] });
      rest.columns = [t("colCode"), t("colName"), t("colBranch"), t("colReason")].map((header, i) => ({ header, width: [12, 28, 20, 50][i] }));
      for (const r of results) if (!r.ok) rest.addRow([r.code, r.name, r.branch, t(`skip_${r.reason}`)]);
    }
    const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()]));
    Object.assign(document.createElement("a"), { href: url, download: `${t("file")}.xlsx` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setSaved(true);
  }

  if (state === "idle") return <Button variant={outline ? "outline" : "default"} disabled={ids.length === 0} onClick={run}>{label}</Button>;
  return (
    <div className="space-y-3">
      <div>
        <p role="status" className="text-sm font-medium text-foreground">{t(state === "running" ? "progress" : "finished", { done: state === "running" ? results.length : opened.length, total: ids.length })}</p>
        {state === "running" && <progress className="mt-2 h-2 w-full" value={results.length} max={ids.length} aria-label={label} />}
      </div>
      {state === "running" && <p className="text-xs text-muted-foreground">{t("keepOpen")}</p>}
      {state === "stopped" && <div role="alert" className="space-y-2 text-sm text-destructive"><p>{t("stopped")}</p><Button size="sm" variant="outline" onClick={run}>{t("continue")}</Button></div>}
      {state !== "running" && opened.length > 0 && (
        <div className="space-y-2">
          <Button onClick={download}><Download className="h-4 w-4" /> {t("download")}</Button>
          <p className="max-w-prose text-sm text-muted-foreground">{t("downloadHint")}</p>
        </div>
      )}
      {skipped.length > 0 && state !== "running" && (
        <div className="border-s-2 border-amber-500 ps-3 text-sm">
          <p className="font-semibold text-foreground">{t("skippedTitle", { count: skipped.length })}</p>
          <ul className="mt-1 max-h-64 space-y-1 overflow-y-auto">
            {skipped.map((r) => !r.ok && <li key={r.id}>{r.name} <bdi className="text-muted-foreground">{r.code}</bdi>: {t(`skip_${r.reason}`)}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

export function StaffAccounts({ missing, waiting, active }: { missing: string[]; waiting: string[]; active: number }) {
  const t = useTranslations("staffAccounts");
  return (
    <div className="space-y-4">
      <Card className="space-y-3 border-border p-5">
        <h2 className="font-semibold text-foreground">{t("missingTitle", { count: missing.length })}</h2>
        <p className="max-w-prose text-sm text-muted-foreground">{t("missingHint")}</p>
        {missing.length > 0 && <OpenAccounts ids={missing} label={t("open", { count: missing.length })} />}
      </Card>
      {waiting.length > 0 && (
        <Card className="space-y-3 border-border p-5">
          <h2 className="font-semibold text-foreground">{t("waitingTitle", { count: waiting.length })}</h2>
          <p className="max-w-prose text-sm text-muted-foreground">{t("waitingHint")}</p>
          <OpenAccounts ids={waiting} label={t("reissue")} outline />
        </Card>
      )}
      <p className="text-sm text-muted-foreground">{t("activeCount", { count: active })}</p>
    </div>
  );
}

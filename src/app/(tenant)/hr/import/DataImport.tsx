"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CheckCircle2, Download, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ImportKind } from "@/lib/imports/access";
import type { AttendancePreview } from "@/lib/imports/attendance";
import type { BalancePreview } from "@/lib/imports/opening-balances";
import { importDataAction, type ImportResult } from "./actions";

export function DataImport({ kinds, start }: { kinds: ImportKind[]; start: ImportKind }) {
  const t = useTranslations("dataImport");
  const [kind, setKind] = useState<ImportKind>(start);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<"check" | "save" | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  function reset(next: ImportKind = kind) {
    setKind(next); setFile(null); setResult(null);
  }

  async function run(save: boolean) {
    if (!file) return setResult({ step: "error", error: "FILE_MISSING" });
    setBusy(save ? "save" : "check");
    const form = new FormData();
    form.set("kind", kind);
    form.set("file", file);
    if (save) {
      form.set("save", "1");
      if (kind === "leave" && result?.step === "balances" && result.preview.revision) form.set("leaveRevision", result.preview.revision);
    }
    try {
      setResult(await importDataAction(form));
    } catch {
      setResult({ step: "error", error: "FAILED" });
    }
    setBusy(null);
  }

  const canSave = (result?.step === "attendance" || result?.step === "balances") && result.preview.ok;
  return (
    <div className="space-y-4">
      {kinds.length > 1 && (
        <nav className="flex gap-6 overflow-x-auto border-b border-border">
          {kinds.map((k) => (
            <button key={k} type="button" disabled={busy !== null} aria-current={k === kind ? "page" : undefined} onClick={() => reset(k)}
              className={cn("-mb-px shrink-0 border-b-2 px-1 py-3 text-sm font-medium", k === kind ? "border-foreground text-foreground" : "border-transparent text-muted-foreground")}>
              {t(`tab_${k}`)}
            </button>
          ))}
        </nav>
      )}

      {result?.step === "done" ? (
        <Card className="border-border p-6 text-center">
          <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
          <p role="status" className="mt-3 font-semibold text-foreground">{t(`done_${kind}`, { count: result.count })}</p>
          <Button className="mt-4" variant="outline" size="sm" onClick={() => reset()}>{t("again")}</Button>
        </Card>
      ) : (
        <Card className="space-y-4 border-border p-5">
          <p className="max-w-prose text-sm text-foreground">{t(`hint_${kind}`)}</p>
          <Button asChild variant="outline" size="sm"><a href={`/api/tenant/import-template/${kind}`}><Download className="h-3.5 w-3.5" /> {t("template")}</a></Button>
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="data-file" className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border px-3 py-3 text-sm focus-within:ring-2 focus-within:ring-ring">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{file?.name ?? t("choose")}</span>
              <input key={`${kind}-${file ? "f" : "e"}`} id="data-file" type="file" className="sr-only" accept={kind === "attendance" ? ".xlsx,.csv,.txt,.dat" : ".xlsx,.csv"}
                onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); }} />
            </label>
            {!canSave && <Button onClick={() => run(false)} disabled={!file || busy !== null}>{busy ? t("checking") : t("check")}</Button>}
          </div>
          {result?.step === "error" && <p role="alert" className="text-sm font-medium text-destructive">{t(`file_${result.error}`)}</p>}
        </Card>
      )}

      {result?.step === "attendance" && <Attendance preview={result.preview} />}
      {result?.step === "balances" && <Balances kind={kind} preview={result.preview} />}
      {canSave && (
        <Button onClick={() => run(true)} disabled={busy !== null}>
          {busy === "save" ? t("saving") : result.step === "attendance" ? t("saveAttendance", { count: result.preview.newPunches }) : t("saveRows", { count: result.preview.rows.length })}
        </Button>
      )}
    </div>
  );
}

const TH = "px-3 py-2 text-start font-medium";
const TD = "px-3 py-2";

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="mt-3 max-h-[60vh] overflow-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-muted text-xs text-muted-foreground"><tr>{head.map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Attendance({ preview }: { preview: AttendancePreview }) {
  const t = useTranslations("dataImport");
  const ar = useLocale() === "ar";
  return (
    <Card className="border-border p-5">
      <p className="font-semibold text-foreground">{t("summary", { shifts: preview.shifts, people: preview.employees.length })}</p>
      {!preview.ok && <p role="alert" className="mt-1 text-sm text-destructive">{t("nothingNew")}</p>}
      {preview.skipped.length > 0 && (
        <div className="mt-3 border-s-2 border-amber-500 ps-3 text-sm">
          <p className="font-semibold text-foreground">{t("skippedTitle")}</p>
          <ul className="mt-1 space-y-1">
            {preview.skipped.map((s) => (
              <li key={s.reason}>{t("skipLine", { reason: t(`skip_${s.reason}`), count: s.count })} <span dir="ltr" className="text-xs text-muted-foreground">({s.examples.join(", ")}{s.count > s.examples.length ? "…" : ""})</span></li>
            ))}
          </ul>
        </div>
      )}
      {preview.employees.length > 0 && (
        <Table head={[t("colCode"), t("colName"), t("colShifts"), t("colMissing"), t("colPeriod")]}>
          {preview.employees.map((e) => (
            <tr key={e.id} className="border-t border-border/60">
              <td className={cn(TD, "tabular-nums")}>{e.code}</td>
              <td className={cn(TD, "font-medium text-foreground")}>{(ar && e.arabicName) || e.name}</td>
              <td className={cn(TD, "tabular-nums")}>{e.shifts}</td>
              <td className={cn(TD, "tabular-nums", e.missingOut > 0 && "font-semibold text-amber-700")}>{e.missingOut}</td>
              <td className={cn(TD, "whitespace-nowrap tabular-nums")}><bdi dir="ltr">{e.first === e.last ? e.first : `${e.first} – ${e.last}`}</bdi></td>
            </tr>
          ))}
        </Table>
      )}
      {preview.employees.some((e) => e.missingOut > 0) && <p className="mt-2 text-xs text-muted-foreground">{t("missingOutNote")}</p>}
    </Card>
  );
}

function Balances({ kind, preview }: { kind: ImportKind; preview: BalancePreview }) {
  const t = useTranslations("dataImport");
  const ar = useLocale() === "ar";
  const rows = [...preview.rows].sort((a, b) => Number(b.errors.length > 0) - Number(a.errors.length > 0) || a.row - b.row);
  const leave = kind === "leave";
  return (
    <Card className="border-border p-5">
      {leave && preview.year !== undefined && <p className="text-sm font-medium text-foreground">{t("leaveYearWarning", { year: preview.year })}</p>}
      {leave && Boolean(preview.priorPending) && <p role="status" className="text-sm text-amber-700">{t("leavePriorPending", { count: preview.priorPending! })}</p>}
      {preview.errorCount > 0 && <p role="alert" className="text-sm font-medium text-destructive">{t("fixRows", { count: preview.errorCount })}</p>}
      <Table head={[t("colRow"), t("colCode"), t("colName"), ...(leave ? [t("colType"), t("colNow"), t("colNew")] : [t("colAmount"), t("colInstalments"), t("colFrom")]), ...(preview.errorCount ? [t("colProblem")] : [])]}>
        {rows.map((r) => (
          <tr key={r.row} className={cn("border-t border-border/60", r.errors.length > 0 && "bg-destructive/5")}>
            <td className={cn(TD, "tabular-nums text-muted-foreground")}>{r.row}</td>
            <td className={cn(TD, "tabular-nums")}>{r.code}</td>
            <td className={cn(TD, "font-medium text-foreground")}>{(ar && r.arabicName) || r.name || "—"}</td>
            {leave
              ? <><td className={TD}>{r.detail}</td><td className={cn(TD, "tabular-nums text-muted-foreground")}>{r.extra ?? "—"}</td><td className={cn(TD, "font-semibold tabular-nums")}>{r.value}</td></>
              : <><td className={cn(TD, "font-semibold tabular-nums")}>{r.value}</td><td className={cn(TD, "tabular-nums")}>{r.extra}</td><td className={cn(TD, "tabular-nums")}><bdi dir="ltr">{r.detail}</bdi></td></>}
            {preview.errorCount > 0 && <td className={cn(TD, "text-destructive")}>{r.errors.map((e) => t(`err_${e}`)).join("، ")}</td>}
          </tr>
        ))}
      </Table>
    </Card>
  );
}

"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ImportPreview } from "@/lib/employees/import";
import { OpenAccounts } from "../accounts/StaffAccounts";
import { commitImportAction, previewImportAction } from "./actions";

type Preview = ImportPreview | { ok: false; fileError: string; rows?: undefined; seatsLeft?: null };

export function ImportClient({ canOpenAccounts }: { /** The company owner, when phone sign-in is on. */ canOpenAccounts: boolean }) {
  const [accounts, setAccounts] = useState(true);
  const [ids, setIds] = useState<string[]>([]);
  const t = useTranslations("employeeImport");
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<"check" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

  const form = () => { const f = new FormData(); if (file) f.set("file", file); return f; };
  const fileMessage = (code: string, seats?: number | null) =>
    t.has(`file_${code}`) ? t(`file_${code}`, { count: seats ?? 0 }) : code;

  async function check() {
    if (!file) { setError(fileMessage("FILE_MISSING")); return; }
    setBusy("check"); setError(null); setPreview(null);
    const result = await previewImportAction(form());
    setBusy(null);
    setPreview(result as Preview);
    if (!result.ok && result.fileError) setError(fileMessage(result.fileError, "seatsLeft" in result ? result.seatsLeft : null));
  }

  async function save() {
    setBusy("save"); setError(null);
    const result = await commitImportAction(form()).catch(() => ({ ok: false as const, error: "FAILED", preview: undefined }));
    setBusy(null);
    if (result.ok) { setIds(result.ids); setDone(result.ids.length); setPreview(null); return; }
    if (result.preview) setPreview(result.preview);
    setError(fileMessage(result.error, result.preview?.seatsLeft));
  }

  function reset() {
    setFile(null); setPreview(null); setDone(null); setError(null);
    if (input.current) input.current.value = "";
  }

  if (done !== null) {
    return (
      <Card className="border-border p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        <p className="mt-3 text-base font-semibold text-foreground">{t("done", { count: done })}</p>
        {canOpenAccounts && accounts && <div className="mx-auto mt-5 max-w-xl border-t border-border pt-5 text-start"><OpenAccounts ids={ids} label={t("accountsLabel")} auto /></div>}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/employees" className="ba-action">{t("goToEmployees")}</Link>
          <Button variant="outline" size="sm" onClick={reset}>{t("importAnother")}</Button>
        </div>
      </Card>
    );
  }

  const full = preview && "validCount" in preview ? preview : null;
  const rows = full?.rows ?? [];
  return (
    <div className="space-y-4">
      <Card className="border-border p-4">
        <p className="text-sm font-semibold text-foreground">{t("step1")}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{t("step1Hint")}</p>
        <a href="/api/tenant/employees/import-template" className="ba-action mt-3 inline-flex"><Download className="h-3.5 w-3.5" /> {t("downloadTemplate")}</a>
      </Card>

      <Card className="border-border p-4">
        <p className="text-sm font-semibold text-foreground">{t("step2")}</p>
        <label htmlFor="import-file" className="mt-3 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-3 text-sm">
          <FileSpreadsheet className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{file?.name ?? t("choose")}</span>
        </label>
        <input
          ref={input}
          id="import-file"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); setError(null); }}
        />
        <Button className="mt-3" size="sm" onClick={check} disabled={!file || busy !== null}>
          <Upload className="h-3.5 w-3.5" /> {busy === "check" ? t("checking") : t("check")}
        </Button>
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      </Card>

      {rows.length > 0 && full && (
        <Card className="border-border p-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="font-semibold text-foreground">{t("rowsTotal", { count: rows.length })}</span>
            <span className="text-emerald-700">{t("rowsValid", { count: full.validCount })}</span>
            {full.errorCount > 0 && <span className="text-destructive">{t("rowsErrors", { count: full.errorCount })}</span>}
            {full.seatsLeft !== null && full.seatsLeft !== undefined && <span className="text-muted-foreground">{t("seatsLeft", { count: full.seatsLeft })}</span>}
          </div>
          {full.errorCount > 0 && <p className="mt-2 text-xs text-amber-700">{t("fixAndReupload")}</p>}
          <div className="mt-3 max-h-[60vh] overflow-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                <tr>
                  {["colRow", "colName", "colCode", "colBranch", "colDepartment", "colPhone", "colSalary", "colStatus"].map((k) => (
                    <th key={k} className="px-3 py-2 text-start font-medium">{t(k)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.row} className={`border-t border-border/60 ${r.errors.length ? "bg-destructive/5" : ""}`}>
                    <td className="px-3 py-2 tabular-nums text-muted-foreground">{r.row}</td>
                    <td className="px-3 py-2 font-medium text-foreground">{r.arabicName || r.fullName}</td>
                    <td className="px-3 py-2 tabular-nums">{r.autoCode ? <span className="text-muted-foreground">{t("autoCode")}</span> : r.employeeCode}</td>
                    <td className="px-3 py-2">{r.branchName}</td>
                    <td className="px-3 py-2">{r.departmentName ?? "—"}</td>
                    <td className="px-3 py-2 tabular-nums" dir="ltr">{r.phone ?? "—"}</td>
                    <td className="px-3 py-2 tabular-nums">{r.salary ?? "—"}</td>
                    <td className="px-3 py-2">
                      {r.errors.length === 0 ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> {t("statusOk")}</span>
                      ) : (
                        <ul className="space-y-0.5 text-destructive">
                          {r.errors.map((code) => (
                            <li key={code} className="flex items-center gap-1"><XCircle className="h-3.5 w-3.5 shrink-0" /> {t(`err_${code}`)}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {full.ok && (
            <>
            {canOpenAccounts && (
              <label className="mt-4 flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1 h-4 w-4" checked={accounts} onChange={(e) => setAccounts(e.target.checked)} />
                <span><span className="font-medium text-foreground">{t("accountsLabel")}</span><br /><span className="text-xs text-muted-foreground">{t("accountsHint")}</span></span>
              </label>
            )}
            <Button className="mt-4" onClick={save} disabled={busy !== null}>
              {busy === "save" ? t("saving") : t("save", { count: rows.length })}
            </Button>
            </>
          )}
        </Card>
      )}
    </div>
  );
}

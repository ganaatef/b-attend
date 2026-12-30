"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { logTenantEvent } from "@/lib/auth/audit";
import { allowedImports, type ImportKind } from "@/lib/imports/access";
import { commitAttendanceImport, planAttendanceImport, type AttendancePreview } from "@/lib/imports/attendance";
import { commitBalances, previewBalances, type BalancePreview } from "@/lib/imports/opening-balances";

export type ImportResult =
  | { step: "error"; error: string }
  | { step: "attendance"; preview: AttendancePreview }
  | { step: "balances"; preview: BalancePreview }
  | { step: "done"; count: number };

/** Checks the file; with save=1 it is checked again and saved. The browser's preview is never trusted. */
export async function importDataAction(formData: FormData): Promise<ImportResult> {
  const session = await getSession();
  const kind = formData.get("kind") as ImportKind;
  if (!session?.tenantId || !(await allowedImports(session)).includes(kind)) return { step: "error", error: "UNAUTHORIZED" };
  const file = formData.get("file");
  if (!file || typeof file === "string" || file.size === 0) return { step: "error", error: "FILE_MISSING" };
  const data = new Uint8Array(await file.arrayBuffer());
  const save = formData.get("save") === "1";
  const companyId = session.tenantId;
  const log = { companyId, actorId: session.sub, actorEmail: session.email, entityId: companyId, reason: file.name.slice(0, 200) };

  try {
    if (kind === "attendance") {
      const { punches, days, ...preview } = await planAttendanceImport(companyId, data);
      if (preview.fileError) return { step: "error", error: preview.fileError };
      if (!save || !preview.ok) return { step: "attendance", preview };
      const saved = await commitAttendanceImport(companyId, { ...preview, punches, days }, session.sub);
      await logTenantEvent({ ...log, action: "ATTENDANCE_IMPORTED", entityType: "Punch", afterData: { ...saved, employees: preview.employees.length } });
      revalidatePath("/attendance");
      return { step: "done", count: saved.punches };
    }
    const preview = await previewBalances(companyId, kind, data);
    if (preview.fileError) return { step: "error", error: preview.fileError };
    if (!save || !preview.ok) return { step: "balances", preview };
    if (kind === "leave" && (typeof preview.year !== "number" || !preview.revision || formData.get("leaveRevision") !== preview.revision)) return { step: "error", error: "LEAVE_PREVIEW_CHANGED" };
    const count = await commitBalances(companyId, kind, preview.rows, session.sub, kind === "leave" ? { year: preview.year!, revision: preview.revision!, priorPending: preview.priorPending!, actorEmail: session.email, reason: log.reason } : undefined);
    const afterData = { rows: preview.rows.map((r) => ({ code: r.code, detail: r.detail, before: r.extra, value: r.value })) };
    if (kind !== "leave") await logTenantEvent({ ...log, action: "ADVANCES_IMPORTED", entityType: "SalaryAdvance", afterData });
    revalidatePath(kind === "leave" ? "/hr/leaves" : "/hr/advances");
    return { step: "done", count };
  } catch (error) {
    if (error instanceof Error && ["LEAVE_PREVIEW_CHANGED", "LEAVE_PENDING_BALANCE", "PAYROLL_BUSY"].includes(error.message)) return { step: "error", error: error.message };
    console.error("[import] failed", error);
    return { step: "error", error: "FAILED" };
  }
}

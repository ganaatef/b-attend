/**
 * The one gate in front of every downloadable report: signed in, allowed,
 * included in the plan, and the company's subscription (trial included) is
 * running. A person who opens the link in the browser gets a readable page;
 * a script gets JSON.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getSession, type SessionPayload } from "@/lib/auth/session";
import { evaluatePermission, getPermissionAccessScopes } from "@/lib/auth/authorization";
import { hasTeamAccess } from "@/lib/auth/employee-directory-scope";
import type { PermissionKey } from "@/lib/auth/permission-catalog";
import { requireActiveSubscription } from "@/lib/auth/tenant";
import { canUseHrFeature } from "@/lib/hr/feature-gates";

export type ExportErrorCode = "UNAUTHORIZED" | "FORBIDDEN" | "PLAN" | "SUBSCRIPTION" | "NOT_FOUND" | "RUN_NOT_APPROVED" | "TOO_MANY_ROWS" | "HR_REPORT_TOO_MANY_ROWS" | "INVALID_DATE_RANGE" | "INVALID_REPORT";

const STATUS: Record<ExportErrorCode, number> = { UNAUTHORIZED: 401, FORBIDDEN: 403, PLAN: 403, SUBSCRIPTION: 403, NOT_FOUND: 404, RUN_NOT_APPROVED: 409, TOO_MANY_ROWS: 413, HR_REPORT_TOO_MANY_ROWS: 413, INVALID_DATE_RANGE: 400, INVALID_REPORT: 400 };
const TEXT: Record<ExportErrorCode, { ar: [string, string]; en: [string, string] }> = {
  UNAUTHORIZED: { ar: ["سجّل الدخول أولًا", "انتهت الجلسة. سجّل الدخول ثم نزّل الملف مرة أخرى."], en: ["Sign in first", "Your session ended. Sign in and download the file again."] },
  FORBIDDEN: { ar: ["ليست لديك صلاحية لهذا الملف", "اطلب الصلاحية من صاحب الشركة أو مسؤول الموارد البشرية."], en: ["You can't open this file", "Ask the company owner or HR for access."] },
  PLAN: { ar: ["هذا الملف غير متاح في باقتك", "تصدير إكسل متاح في باقة أعلى. راجع صفحة الاشتراك."], en: ["Not in your plan", "Excel export is in a higher plan. See the billing page."] },
  SUBSCRIPTION: { ar: ["الاشتراك متوقف", "الفترة التجريبية أو الاشتراك انتهى. جدّده من صفحة الاشتراك وبعدها نزّل الملف."], en: ["Your subscription has ended", "Renew from the billing page, then download the file."] },
  NOT_FOUND: { ar: ["الملف غير موجود", "ربما حُذف الملف أو أن الرابط قديم."], en: ["Not found", "It may have been deleted, or the link is old."] },
  TOO_MANY_ROWS: { ar: ["التقرير أكبر من الحد المسموح", "عدد سجلات الحضور أكبر من 5000. صغّر نطاق التاريخ أو اختر فرعًا أو قسمًا، ثم أعد التصدير. لم يتم تصدير ملف ناقص."], en: ["Report exceeds the row limit", "More than 5,000 attendance records match. Narrow the date range, branch or department and export again. No incomplete file was exported."] },
  HR_REPORT_TOO_MANY_ROWS: { ar: ["التقرير أكبر من الحد المسموح", "يتجاوز أحد التقارير 5000 سجل. لم يتم تنزيل ملف ناقص. تواصل مع مسؤول النظام لتقسيم التقرير."], en: ["Report exceeds the row limit", "One report has more than 5,000 source records. No incomplete download was generated. Contact your administrator to arrange a split export."] },
  INVALID_DATE_RANGE: { ar: ["نطاق التاريخ غير صحيح", "اختر تاريخ بداية ونهاية صحيحين."], en: ["Invalid date range", "Choose a valid start and end date."] },
  INVALID_REPORT: { ar: ["نوع التقرير غير صحيح", "اختر تقريرًا من صفحة التقارير."], en: ["Invalid report type", "Select a report from the reports page."] },
  RUN_NOT_APPROVED: {
    ar: ["المسير غير معتمد بعد", "يصدر ملف صرف الرواتب بعد اعتماد المسير. افتح المسير، وحوّله للمراجعة، ثم اعتمده."],
    en: ["This payroll isn't approved yet", "The payment file is available after approval. Open the run, move it to review, then approve it."],
  },
};

export function exportError(request: NextRequest, code: ExportErrorCode) {
  const status = STATUS[code];
  if (!(request.headers.get("accept") ?? "").includes("text/html")) return NextResponse.json({ error: code }, { status });
  const en = request.cookies.get("NEXT_LOCALE")?.value === "en";
  const [title, body] = TEXT[code][en ? "en" : "ar"];
  const html = `<!doctype html><html lang="${en ? "en" : "ar"}" dir="${en ? "ltr" : "rtl"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.7 system-ui,"Segoe UI",Tahoma,sans-serif;background:#f3f4f3;color:#17191a}main{max-width:26rem;padding:2rem}h1{font-size:1.5rem;margin:0 0 .5rem}p{margin:0 0 1.5rem;color:#4c5557}a{display:inline-block;padding:.7rem 1.4rem;border-radius:8px;background:#17191a;color:#fff;text-decoration:none}</style>
<main><h1>${title}</h1><p>${body}</p><a href="javascript:history.length>1?history.back():window.close()">${en ? "Go back" : "رجوع"}</a></main></html>`;
  return new NextResponse(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

type Tenant = SessionPayload & { tenantId: string };

export async function exportAccess(
  request: NextRequest,
  options: {
    /** Any of these, for the whole company. */
    anyOf: PermissionKey[];
    /** Branch managers keep the exports the route narrows to their branches. */
    branchManagers?: boolean;
    /** The route explicitly filters every employee and related record by the export grant. */
    teamScoped?: boolean;
    /** Excel exports are a plan feature; plain reports are not. */
    excelFeature?: boolean;
  },
): Promise<{ ok: true; session: Tenant; can: (permission: PermissionKey) => Promise<boolean> } | { ok: false; response: NextResponse }> {
  const fail = (code: ExportErrorCode) => ({ ok: false as const, response: exportError(request, code) });
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return fail("UNAUTHORIZED");
  const tenantId = session.tenantId;
  const can = async (permission: PermissionKey) => (await evaluatePermission({ companyId: tenantId, userId: session.sub, legacyRole: session.role, permission })).allowed;

  let allowed = session.role === "BRANCH_MANAGER" && options.branchManagers === true;
  for (const permission of options.anyOf) allowed = allowed || await can(permission) || (options.teamScoped === true && hasTeamAccess(await getPermissionAccessScopes({ companyId: tenantId, userId: session.sub, legacyRole: session.role, permission })));
  if (!allowed) return fail("FORBIDDEN");
  if (options.excelFeature && !(await canUseHrFeature(tenantId, "hr_excel_export")).allowed && !(await canUseHrFeature(tenantId, "excel_export")).allowed) return fail("PLAN");
  if (!(await requireActiveSubscription(tenantId))) return fail("SUBSCRIPTION");
  return { ok: true, session: { ...session, tenantId }, can };
}

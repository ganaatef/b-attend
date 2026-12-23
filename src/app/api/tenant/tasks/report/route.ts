/** GET — the task report as an Excel file (same filters as /tasks/reports). */
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { requireActiveSubscription } from "@/lib/auth/tenant";
import { exportError } from "@/lib/export-access";
import { logTenantEvent } from "@/lib/auth/audit";
import { taskReport, taskReportWorkbook } from "@/lib/tasks/report";

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session || session.kind !== "tenant" || !session.tenantId) return exportError(request, "UNAUTHORIZED");
  const sp = request.nextUrl.searchParams;
  const actor = { companyId: session.tenantId, userId: session.sub, role: session.role, email: session.email };
  const report = await taskReport(actor, {
    from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined, groupBy: sp.get("group") ?? undefined,
    divisionId: sp.get("division") || undefined, branchId: sp.get("branch") || undefined, departmentId: sp.get("department") || undefined,
  });
  if (!report) return exportError(request, "FORBIDDEN");
  if (!(await requireActiveSubscription(session.tenantId))) return exportError(request, "SUBSCRIPTION");
  const locale = request.cookies.get("NEXT_LOCALE")?.value === "en" ? "en" : "ar";
  const file = await taskReportWorkbook(report, locale);
  await logTenantEvent({ companyId: actor.companyId, actorId: actor.userId, actorEmail: actor.email, action: "TASK_REPORT_EXPORTED", entityType: "Task", reason: `${report.from}..${report.to} by ${report.groupBy}` });
  const name = `${locale === "ar" ? "تقرير-المهام" : "task-report"}-${report.from}-${report.to}.xlsx`;
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}

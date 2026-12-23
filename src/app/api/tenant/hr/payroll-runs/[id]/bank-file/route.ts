/** GET /api/tenant/hr/payroll-runs/[id]/bank-file — salary payment file (bank / wallet / cash) for an approved or locked run. */
import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { db } from "@/lib/db";
import { exportAccess, exportError } from "@/lib/export-access";
import { logTenantEvent } from "@/lib/auth/audit";
import { buildBankTransferFile } from "@/lib/hr/bank-transfer-file";
import { getCompanyTimeZone } from "@/lib/time/tenant-zone";
import { getStatusLabel } from "@/lib/status-labels";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // Bank accounts: only people who manage the whole company's payroll.
  const access = await exportAccess(req, { anyOf: ["payroll.manage"] });
  if (!access.ok) return access.response;
  const { session } = access;
  const companyId = session.tenantId;
  const { id } = await params;
  const run = await db.payrollRun.findFirst({
    where: { id, companyId },
    select: {
      id: true, month: true, year: true, status: true,
      lines: {
        select: {
          netAmount: true,
          employee: { select: { employeeCode: true, fullName: true, arabicName: true, branch: { select: { name: true } }, payrollProfile: { select: { paymentMethod: true, bankName: true, bankAccount: true, walletNumber: true } } } },
        },
      },
    },
  });
  if (!run) return exportError(req, "NOT_FOUND");
  if (run.status !== "APPROVED" && run.status !== "LOCKED") return exportError(req, "RUN_NOT_APPROVED");

  const locale = (await getLocale()) === "en" ? "en" : "ar";
  const [tenant, timeZone] = await Promise.all([db.tenant.findUnique({ where: { id: companyId }, select: { name: true } }), getCompanyTimeZone(companyId)]);
  const file = await buildBankTransferFile({
    locale,
    companyName: tenant?.name ?? "",
    period: `${run.year}-${String(run.month).padStart(2, "0")}`,
    status: getStatusLabel(run.status, locale),
    generatedAt: new Date().toLocaleString(locale === "ar" ? "ar-EG" : "en-GB", { timeZone, dateStyle: "medium", timeStyle: "short" }),
    rows: run.lines.map((l) => ({
      code: l.employee.employeeCode,
      name: (locale === "ar" ? l.employee.arabicName : null) || l.employee.fullName,
      branch: l.employee.branch?.name ?? null,
      method: l.employee.payrollProfile?.paymentMethod ?? "BANK_TRANSFER",
      bankName: l.employee.payrollProfile?.bankName ?? null,
      bankAccount: l.employee.payrollProfile?.bankAccount ?? null,
      walletNumber: l.employee.payrollProfile?.walletNumber ?? null,
      net: Number(l.netAmount ?? 0),
    })),
  });
  await logTenantEvent({ companyId, actorId: session.sub, actorEmail: session.email, action: "PAYROLL_EXPORTED", entityType: "PayrollRun", entityId: run.id, reason: "Salary payment (bank transfer) file" });
  const name = `${locale === "ar" ? "صرف-المرتبات" : "salary-payments"}-${run.year}-${String(run.month).padStart(2, "0")}.xlsx`;
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}

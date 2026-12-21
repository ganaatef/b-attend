import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireMobileEmployee } from "@/lib/auth/mobile";
import { hrFeatureBlocked } from "@/lib/mobile/self-service";

/**
 * The employee's own payslips from approved or locked payroll runs. Only when
 * the company turned on "Employees see their payslip" (off by default).
 */
export async function GET(request: NextRequest) {
  const context = await requireMobileEmployee(request);
  if (!context) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const companyId = context.employee.companyId;
  const settings = await db.companySettings.findUnique({
    where: { companyId },
    select: { showPayslipsToEmployees: true, currency: true },
  });
  if (!settings?.showPayslipsToEmployees) return NextResponse.json({ error: "PAYSLIPS_DISABLED" }, { status: 403 });
  const blocked = await hrFeatureBlocked(companyId, "hr_payroll");
  if (blocked) return blocked;

  const lines = await db.payrollRunLine.findMany({
    where: {
      companyId,
      employeeId: context.employee.id,
      payrollRun: { companyId, status: { in: ["APPROVED", "LOCKED"] } },
    },
    orderBy: [{ payrollRun: { year: "desc" } }, { payrollRun: { month: "desc" } }],
    take: 24,
    select: {
      id: true,
      presentDays: true,
      absentDays: true,
      leaveDays: true,
      workedHours: true,
      overtimeHours: true,
      lateMinutes: true,
      baseSalary: true,
      overtimePay: true,
      absenceDeduction: true,
      lateDeduction: true,
      ruleDeductions: true,
      ruleIncentives: true,
      insuranceEmployee: true,
      incomeTax: true,
      martyrsFund: true,
      statutoryCompanyPaid: true,
      grossAdditions: true,
      grossDeductions: true,
      netAmount: true,
      payrollRun: { select: { month: true, year: true, status: true } },
    },
  });
  return NextResponse.json({
    currency: settings.currency ?? "EGP",
    payslips: lines.map(({ payrollRun, ...line }) => ({ ...line, month: payrollRun.month, year: payrollRun.year })),
  });
}

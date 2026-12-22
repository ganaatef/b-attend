/** Loads a payslip (one payroll line) and decides who may see it. */
import { db } from "@/lib/db";
import { evaluatePermission } from "@/lib/auth/authorization";

export async function loadPayslip(lineId: string) {
  return db.payrollRunLine.findUnique({
    where: { id: lineId },
    include: {
      payrollRun: { select: { id: true, year: true, month: true, periodStart: true, periodEnd: true, status: true, companyId: true } },
      employee: { select: { id: true, fullName: true, arabicName: true, employeeCode: true, jobTitle: true, userId: true, branchId: true, departmentId: true, branch: { select: { name: true } }, department: { select: { name: true } } } },
      tenant: { select: { name: true, settings: { select: { currency: true, showPayslipsToEmployees: true } } } },
    },
  });
}
export type Payslip = NonNullable<Awaited<ReturnType<typeof loadPayslip>>>;

/** The employee (when payslips are shown to employees and the run is approved) or payroll viewers in scope. */
export async function canSeePayslip(slip: Payslip, viewer: { companyId: string; userId: string; role: string }) {
  if (slip.companyId !== viewer.companyId) return false;
  const released = slip.payrollRun.status === "APPROVED" || slip.payrollRun.status === "LOCKED";
  if (slip.employee.userId === viewer.userId) return released && !!slip.tenant.settings?.showPayslipsToEmployees;
  const allowed = await evaluatePermission({
    companyId: viewer.companyId, userId: viewer.userId, legacyRole: viewer.role, permission: "payroll.view",
    scope: { branchId: slip.employee.branchId, departmentId: slip.employee.departmentId, targetUserId: slip.employee.userId },
  });
  return allowed.allowed && viewer.role !== "EMPLOYEE";
}

/** Payslip is released to the employee (for the staff app's signed link). */
export function releasedToEmployee(slip: Payslip) {
  return (slip.payrollRun.status === "APPROVED" || slip.payrollRun.status === "LOCKED") && !!slip.tenant.settings?.showPayslipsToEmployees;
}

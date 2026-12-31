import { db } from "@/lib/db";
import { reportAssetWhere, type HrReportGrant, type HrReportId } from "@/lib/hr/report-access";

/** Card metrics use the same grant as the actual download; no query for a forbidden card. */
export async function getHrReportCounts(companyId: string, grants: Map<HrReportId, HrReportGrant>) {
  const count = async (id: HrReportId, grant: HrReportGrant): Promise<number> => {
    const employee = grant.employeeWhere;
    switch (id) {
      case "employee-master":
      case "headcount": return db.employee.count({ where: employee });
      case "contracts-expiry": return db.employeeContract.count({ where: { companyId, employee, status: "ACTIVE" } });
      case "documents-expiry": return db.employeeDocument.count({ where: { companyId, employee } });
      case "missing-documents": return db.employeeDocument.count({ where: { companyId, employee, status: "MISSING" } });
      case "leave-balance": return db.leaveBalance.count({ where: { companyId, employee } });
      case "leave-usage": return db.leaveRequest.count({ where: { companyId, employee } });
      case "warnings": return db.employeeWarning.count({ where: { companyId, employee } });
      case "training": return db.trainingAssignment.count({ where: { companyId, employee } });
      case "assets": return db.asset.count({ where: reportAssetWhere(companyId, grant) });
      case "onboarding": return db.onboardingTask.count({ where: { companyId, employee } });
      case "offboarding": return db.offboardingTask.count({ where: { companyId, employee } });
      case "payroll-profiles": return db.payrollProfile.count({ where: { companyId, employee } });
      case "payroll-runs": return db.payrollRun.count({ where: { companyId } });
    }
  };
  return new Map(await Promise.all([...grants].map(async ([id, grant]) => [id, await count(id, grant)] as const)));
}

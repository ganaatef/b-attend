/**
 * Who may open an uploaded file: the person it is about, whoever uploaded it,
 * or, by what the file is for:
 *  - a leave certificate: someone allowed to approve that person's leave;
 *  - an employee document (ID, contract…): someone who manages documents or
 *    may see that employee's sensitive data.
 * All checks use the employee's branch/department scope. Everyone else gets
 * "not found".
 */

import { db } from "@/lib/db";
import { evaluatePermission } from "@/lib/auth/authorization";
import { HR_PERMISSION_IAM_MAP, getManagedBranchIds } from "@/lib/hr/permissions";
import { ATTACHMENT_PURPOSE } from "./attachments";

export interface AttachmentViewer {
  companyId: string;
  userId: string;
  role: string;
}

export async function canViewAttachment(viewer: AttachmentViewer, attachment: { companyId: string; employeeId: string | null; uploadedById: string | null; purpose: string }) {
  if (attachment.companyId !== viewer.companyId) return false;
  if (attachment.uploadedById && attachment.uploadedById === viewer.userId) return true;
  if (!attachment.employeeId) return false;
  const employee = await db.employee.findFirst({
    where: { id: attachment.employeeId, companyId: viewer.companyId },
    select: { branchId: true, departmentId: true, userId: true },
  });
  if (!employee) return false;
  if (employee.userId && employee.userId === viewer.userId) return true;
  const scope = { branchId: employee.branchId, departmentId: employee.departmentId, targetUserId: employee.userId };
  const check = (permission: Parameters<typeof evaluatePermission>[0]["permission"]) =>
    evaluatePermission({ companyId: viewer.companyId, userId: viewer.userId, legacyRole: viewer.role, permission, scope });
  let decision;
  if (attachment.purpose === ATTACHMENT_PURPOSE.LEAVE_EVIDENCE) {
    decision = await check(HR_PERMISSION_IAM_MAP.APPROVE_LEAVE);
  } else if (attachment.purpose === ATTACHMENT_PURPOSE.EMPLOYEE_DOCUMENT) {
    decision = await check(HR_PERMISSION_IAM_MAP.MANAGE_DOCUMENTS);
    if (!decision.allowed) decision = await check("employees.sensitive.view");
  } else {
    return false;
  }
  if (!decision.allowed) return false;
  // Legacy branch managers only see their own branches (as in leave approval).
  if (decision.source === "legacy" && viewer.role === "BRANCH_MANAGER") {
    if (!employee.branchId) return false;
    return (await getManagedBranchIds(viewer.userId, viewer.companyId)).includes(employee.branchId);
  }
  return true;
}

/**
 * Who may open an uploaded file: the person it is about, whoever uploaded it,
 * or someone allowed to approve that person's leave (same scope rules as the
 * approval itself). Everyone else gets "not found".
 */

import { db } from "@/lib/db";
import { evaluatePermission } from "@/lib/auth/authorization";
import { HR_PERMISSION_IAM_MAP, getManagedBranchIds } from "@/lib/hr/permissions";

export interface AttachmentViewer {
  companyId: string;
  userId: string;
  role: string;
}

export async function canViewAttachment(viewer: AttachmentViewer, attachment: { companyId: string; employeeId: string | null; uploadedById: string | null }) {
  if (attachment.companyId !== viewer.companyId) return false;
  if (attachment.uploadedById && attachment.uploadedById === viewer.userId) return true;
  if (!attachment.employeeId) return false;
  const employee = await db.employee.findFirst({
    where: { id: attachment.employeeId, companyId: viewer.companyId },
    select: { branchId: true, departmentId: true, userId: true },
  });
  if (!employee) return false;
  if (employee.userId && employee.userId === viewer.userId) return true;
  const decision = await evaluatePermission({
    companyId: viewer.companyId,
    userId: viewer.userId,
    legacyRole: viewer.role,
    permission: HR_PERMISSION_IAM_MAP.APPROVE_LEAVE,
    scope: { branchId: employee.branchId, departmentId: employee.departmentId, targetUserId: employee.userId },
  });
  if (!decision.allowed) return false;
  // Legacy branch managers only see their own branches (as in leave approval).
  if (decision.source === "legacy" && viewer.role === "BRANCH_MANAGER") {
    if (!employee.branchId) return false;
    return (await getManagedBranchIds(viewer.userId, viewer.companyId)).includes(employee.branchId);
  }
  return true;
}

/**
 * Approving / rejecting a leave request, shared by the HR web actions and the
 * manager screens of the staff app. Same checks either way: the actor needs
 * leave approval on the employee's scope, and only a pending request moves.
 */
import { db } from "@/lib/db";
import { evaluatePermission } from "@/lib/auth/authorization";
import { logTenantEvent } from "@/lib/auth/audit";
import { loadHolidayYmds } from "@/lib/attendance/holidays";
import { HR_PERMISSION_IAM_MAP, getManagedBranchIds } from "@/lib/hr/permissions";
import { applyLeaveBalanceChange, checkLeaveBalance, ensureLeaveBalances, lockEmployeeLeave } from "@/lib/hr/leave-balances";
import { leaveDayKeys, leaveYear } from "@/lib/hr/leave-rules";
import { LEAVE_REQUEST_ERROR_MESSAGES } from "@/lib/hr/leave-requests";
import { ymdFromDayKey } from "@/lib/time/tenant-time";
import { WORKED_DURING_LEAVE, workedLeaveDays } from "@/lib/hr/worked-leave-days";
import { employeeLoginUserIds } from "@/lib/attendance/overtime-requests";
import { guardPayrollWrite, PAYROLL_BUSY_MESSAGE } from "./payroll-guard";
import { materializeApprovedLeave } from "./leave-attendance";
import { notifyRequestDecided } from "@/lib/notifications/request-events";

type Actor = { tenantId: string; userId: string; role: string; email: string };
type Result = { ok: true; employeeId: string } | { ok: false; error: string };

export async function approveLeaveRequest(s: Actor, leaveRequestId: string, options: { workedConfirmed?: boolean } = {}): Promise<Result> {
  const lr = await db.leaveRequest.findFirst({ where: { id: leaveRequestId, companyId: s.tenantId } });
  if (!lr) return { ok: false, error: "Leave request not found" };
  const targetEmployee = await db.employee.findFirst({
    where: { id: lr.employeeId, companyId: s.tenantId, deletedAt: null },
    select: { branchId: true, departmentId: true, userId: true, divisionId: true },
  });
  if (!targetEmployee) return { ok: false, error: "Employee not found" };
  if ((await employeeLoginUserIds(s.tenantId, lr.employeeId, targetEmployee.userId)).includes(s.userId)) return { ok: false, error: "You cannot decide your own leave request" };
  const authorization = await evaluatePermission({
    companyId: s.tenantId,
    userId: s.userId,
    legacyRole: s.role,
    permission: HR_PERMISSION_IAM_MAP.APPROVE_LEAVE,
    scope: {
      branchId: targetEmployee.branchId,
      departmentId: targetEmployee.departmentId,
      targetEmployeeId: lr.employeeId,
      targetUserId: targetEmployee.userId,
      divisionId: targetEmployee.divisionId,
    },
  });
  if (!authorization.allowed) return { ok: false, error: "Permission denied" };
  if (lr.status !== "PENDING") return { ok: false, error: "Request is not pending" };

  // Only the legacy-role fallback needs the historical managerId boundary.
  // Explicit IAM assignments have already been scope-matched above.
  if (authorization.source === "legacy" && s.role === "BRANCH_MANAGER") {
    if (!targetEmployee.branchId) return { ok: false, error: "Employee has no branch assigned" };
    const managedIds = await getManagedBranchIds(s.userId, s.tenantId);
    if (!managedIds.includes(targetEmployee.branchId)) return { ok: false, error: "Permission denied: employee not in your branch" };
  }

  // Leave dates are day keys (UTC midnight of tenant dates); walk calendar
  // dates. Public holidays inside the leave stay holidays, not leave days.
  const holidayYmds = await loadHolidayYmds(s.tenantId, ymdFromDayKey(lr.startDate), ymdFromDayKey(lr.endDate));
  const days = leaveDayKeys(lr.startDate, lr.endDate).filter((day) => !holidayYmds.has(ymdFromDayKey(day)));
  const balanceTarget = { companyId: s.tenantId, employeeId: lr.employeeId, leaveTypeId: lr.leaveTypeId, year: leaveYear(lr.startDate) };

  const approved = await db.$transaction(async (tx) => {
    const payroll = await guardPayrollWrite(tx, s.tenantId, lr.startDate, lr.endDate);
    if (payroll) return payroll === "PERIOD_CLOSED" ? "CLOSED" as const : "BUSY" as const;
    await lockEmployeeLeave(tx, s.tenantId, lr.employeeId);
    const current = await tx.leaveRequest.findFirst({ where: { id: leaveRequestId, companyId: s.tenantId, status: "PENDING" }, select: { id: true } });
    if (!current) return "NOT_PENDING" as const;
    if (!options.workedConfirmed && (await workedLeaveDays(s.tenantId, [lr], tx)).size > 0) return "WORKED" as const;
    const fits = await checkLeaveBalance(balanceTarget, "approve", lr.daysCount, tx);
    if (!fits.ok) return "BALANCE" as const;
    // Only a still-pending request moves, so a double click cannot count the days twice.
    const decided = await tx.leaveRequest.updateMany({
      where: { id: leaveRequestId, companyId: s.tenantId, status: "PENDING" },
      data: { status: "APPROVED", approvedById: s.userId, approvedAt: new Date() },
    });
    if (decided.count !== 1) return "NOT_PENDING" as const;
    await applyLeaveBalanceChange(balanceTarget, "approve", lr.daysCount, tx);
    await materializeApprovedLeave(tx, s.tenantId, lr.employeeId, days);
    return "APPROVED" as const;
  }, { isolationLevel: "ReadCommitted", timeout: 30_000 });
  if (approved === "BUSY") return { ok: false, error: PAYROLL_BUSY_MESSAGE };
  if (approved === "CLOSED") return { ok: false, error: "Payroll for these dates is approved or locked. Ask payroll to review it before changing attendance" };
  if (approved === "WORKED") return { ok: false, error: WORKED_DURING_LEAVE };
  if (approved === "BALANCE") return { ok: false, error: LEAVE_REQUEST_ERROR_MESSAGES.INSUFFICIENT_LEAVE_BALANCE };
  if (approved !== "APPROVED") return { ok: false, error: "Request is not pending" };

  await logTenantEvent({ companyId: s.tenantId, actorId: s.userId, actorEmail: s.email, action: "LEAVE_REQUEST_APPROVED", entityType: "LeaveRequest", entityId: leaveRequestId, reason: `${lr.daysCount} days approved` });
  await notifyRequestDecided({ companyId: s.tenantId, employeeId: lr.employeeId, kind: "LEAVE", approved: true, facts: { date: ymdFromDayKey(lr.startDate), endDate: ymdFromDayKey(lr.endDate), days: lr.daysCount } });
  return { ok: true, employeeId: lr.employeeId };
}

export async function rejectLeaveRequest(s: Actor, leaveRequestId: string, managerNotes?: string): Promise<Result> {
  const lr = await db.leaveRequest.findFirst({ where: { id: leaveRequestId, companyId: s.tenantId } });
  if (!lr) return { ok: false, error: "Leave request not found" };
  const targetEmployee = await db.employee.findFirst({
    where: { id: lr.employeeId, companyId: s.tenantId, deletedAt: null },
    select: { branchId: true, departmentId: true, userId: true, divisionId: true },
  });
  if (!targetEmployee) return { ok: false, error: "Employee not found" };
  if ((await employeeLoginUserIds(s.tenantId, lr.employeeId, targetEmployee.userId)).includes(s.userId)) return { ok: false, error: "You cannot decide your own leave request" };
  const authorization = await evaluatePermission({
    companyId: s.tenantId,
    userId: s.userId,
    legacyRole: s.role,
    permission: HR_PERMISSION_IAM_MAP.APPROVE_LEAVE,
    scope: {
      branchId: targetEmployee.branchId,
      departmentId: targetEmployee.departmentId,
      targetEmployeeId: lr.employeeId,
      targetUserId: targetEmployee.userId,
      divisionId: targetEmployee.divisionId,
    },
  });
  if (!authorization.allowed) return { ok: false, error: "Permission denied" };
  if (lr.status !== "PENDING") return { ok: false, error: "Request is not pending" };

  // Only the legacy-role fallback needs the historical managerId boundary.
  // Explicit IAM assignments have already been scope-matched above.
  if (authorization.source === "legacy" && s.role === "BRANCH_MANAGER") {
    if (!targetEmployee.branchId) return { ok: false, error: "Employee has no branch assigned" };
    const managedIds = await getManagedBranchIds(s.userId, s.tenantId);
    if (!managedIds.includes(targetEmployee.branchId)) return { ok: false, error: "Permission denied: employee not in your branch" };
  }

  const balanceTarget = { companyId: s.tenantId, employeeId: lr.employeeId, leaveTypeId: lr.leaveTypeId, year: leaveYear(lr.startDate) };
  const rejected = await db.$transaction(async (tx) => {
    await lockEmployeeLeave(tx, s.tenantId, lr.employeeId);
    await ensureLeaveBalances(s.tenantId, lr.employeeId, balanceTarget.year, tx);
    const decided = await tx.leaveRequest.updateMany({
      where: { id: leaveRequestId, status: "PENDING" },
      data: { status: "REJECTED", rejectedById: s.userId, rejectedAt: new Date(), managerNotes: managerNotes || null },
    });
    if (decided.count !== 1) return false;
    await applyLeaveBalanceChange(balanceTarget, "reject", lr.daysCount, tx);
    return true;
  }, { isolationLevel: "ReadCommitted", timeout: 30_000 });
  if (!rejected) return { ok: false, error: "Request is not pending" };

  await logTenantEvent({ companyId: s.tenantId, actorId: s.userId, actorEmail: s.email, action: "LEAVE_REQUEST_REJECTED", entityType: "LeaveRequest", entityId: leaveRequestId, reason: managerNotes || "Rejected" });
  await notifyRequestDecided({ companyId: s.tenantId, employeeId: lr.employeeId, kind: "LEAVE", approved: false, facts: { date: ymdFromDayKey(lr.startDate), endDate: ymdFromDayKey(lr.endDate), days: lr.daysCount, notes: managerNotes || null } });
  return { ok: true, employeeId: lr.employeeId };
}

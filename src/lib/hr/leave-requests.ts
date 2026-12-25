/**
 * Creating a leave request, shared by HR on the web, employee self-service on
 * the web and the TeamLano mobile API, so all three validate dates,
 * overlaps and balances the same way. Callers check permissions and write
 * their own audit entry.
 */

import { db } from "@/lib/db";
import { dayKeyFromYmd, isYmd } from "@/lib/time/tenant-time";
import { applyLeaveBalanceChange, checkLeaveBalance, ensureDefaultLeaveTypes, lockEmployeeLeave } from "./leave-balances";
import { leaveDayKeys, leaveDaysCount, leaveYear } from "./leave-rules";
import { countNonHolidayDays, loadHolidayYmds } from "@/lib/attendance/holidays";
import { workedLeaveDays } from "./worked-leave-days";
import { guardPayrollWrite, PAYROLL_BUSY_MESSAGE } from "./payroll-guard";
import { materializeApprovedLeave } from "./leave-attendance";
import { notifyRequestCreated } from "@/lib/notifications/request-events";
import { ATTACHMENT_PURPOSE, type PreparedFile } from "@/lib/files/attachments";

/** Longest single leave request, in days. */
export const MAX_LEAVE_REQUEST_DAYS = 366;

export interface CreateLeaveRequestInput {
  companyId: string;
  employeeId: string;
  leaveTypeId: string;
  /** Tenant calendar dates, "YYYY-MM-DD". */
  startYmd: string;
  endYmd: string;
  reason?: string | null;
  requestedById: string | null;
  /** Supporting document, already checked by prepareUpload. */
  document?: PreparedFile | null;
  /**
   * HR recording leave for someone may skip a required document (they hold
   * the paper copy). Employee self-service never sets this.
   */
  allowMissingDocument?: boolean;
}

export type CreateLeaveRequestError =
  | "INVALID_DATE_RANGE"
  | "LEAVE_TYPE_NOT_FOUND"
  | "OVERLAPPING_LEAVE_REQUEST"
  | "INSUFFICIENT_LEAVE_BALANCE"
  | "ONLY_PUBLIC_HOLIDAYS"
  | "DOCUMENT_REQUIRED"
  | "ABSENCE_NOT_ELIGIBLE"
  | "PERIOD_CLOSED" | "PAYROLL_BUSY";

export async function createLeaveRequest(input: CreateLeaveRequestInput, options: { settleAbsentDay?: boolean } = {}) {
  if (!isYmd(input.startYmd) || !isYmd(input.endYmd)) return { ok: false as const, code: "INVALID_DATE_RANGE" as CreateLeaveRequestError };
  const calendarDays = leaveDaysCount(input.startYmd, input.endYmd);
  if (calendarDays < 1 || calendarDays > MAX_LEAVE_REQUEST_DAYS) return { ok: false as const, code: "INVALID_DATE_RANGE" as CreateLeaveRequestError };
  // Public holidays inside the leave are not leave days.
  const holidays = await loadHolidayYmds(input.companyId, input.startYmd, input.endYmd);
  const daysCount = countNonHolidayDays(input.startYmd, input.endYmd, holidays);
  if (daysCount < 1) return { ok: false as const, code: "ONLY_PUBLIC_HOLIDAYS" as CreateLeaveRequestError };
  const startDate = dayKeyFromYmd(input.startYmd);
  const endDate = dayKeyFromYmd(input.endYmd);

  await ensureDefaultLeaveTypes(input.companyId);
  const outcome = await db.$transaction(async (tx) => {
    // Serialize all requests and decisions for this employee (across types/years),
    // so even uncapped overlapping requests cannot both be inserted.
    const payroll = await guardPayrollWrite(tx, input.companyId, startDate, endDate);
    if (payroll) return { ok: false as const, code: payroll as CreateLeaveRequestError };
    await lockEmployeeLeave(tx, input.companyId, input.employeeId);
    const leaveType = await tx.leaveType.findFirst({
      where: { id: input.leaveTypeId, companyId: input.companyId, active: true },
    });
    if (!leaveType) return { ok: false as const, code: "LEAVE_TYPE_NOT_FOUND" as CreateLeaveRequestError };
    if (leaveType.requiresDocument && !input.document && (options.settleAbsentDay || !input.allowMissingDocument)) {
      return { ok: false as const, code: "DOCUMENT_REQUIRED" as CreateLeaveRequestError };
    }

    const overlap = await tx.leaveRequest.findFirst({
      where: {
        companyId: input.companyId,
        employeeId: input.employeeId,
        status: { in: ["PENDING", "APPROVED"] },
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
      select: { id: true },
    });
    if (overlap) return { ok: false as const, code: "OVERLAPPING_LEAVE_REQUEST" as CreateLeaveRequestError };

    const target = { companyId: input.companyId, employeeId: input.employeeId, leaveTypeId: leaveType.id, year: leaveYear(startDate) };
    // Automatic approval must not overwrite a day already worked. Route it
    // to a manager for explicit confirmation instead.
    const worked = !options.settleAbsentDay && !leaveType.requiresApproval && (await workedLeaveDays(input.companyId, [{ id: "new", employeeId: input.employeeId, startDate, endDate }], tx)).size > 0;
    const pending = (leaveType.requiresApproval || worked) && !options.settleAbsentDay;
    const transition = pending ? "request" : "requestApproved";
    const fits = await checkLeaveBalance(target, transition, daysCount, tx);
    if (!fits.ok) return { ok: false as const, code: "INSUFFICIENT_LEAVE_BALANCE" as CreateLeaveRequestError, available: fits.available };

    // Only the scoped month-closing path uses this option. Keep it atomic:
    // an ineligible/changed absent day never leaves a pending request behind.
    if (options.settleAbsentDay) {
      if (daysCount !== 1 || calendarDays !== 1 || !leaveType.paid ||
          leaveType.annualAllowanceDays <= 0 || leaveType.requiresDocument || !input.requestedById) {
        return { ok: false as const, code: "ABSENCE_NOT_ELIGIBLE" as CreateLeaveRequestError };
      }
      // Share the rest-day lock so a concurrent rest conversion cannot race.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`rest:${input.employeeId}`}))`;
      const claimed = await tx.attendanceDay.updateMany({
        where: { companyId: input.companyId, employeeId: input.employeeId, date: startDate, status: "ABSENT", actualClockIn: null, actualClockOut: null },
        data: { status: "LEAVE", notes: "Leave approved", absenceKind: null, exceptionFlags: null },
      });
      if (claimed.count !== 1) return { ok: false as const, code: "ABSENCE_NOT_ELIGIBLE" as CreateLeaveRequestError };
      await tx.schedule.updateMany({
        where: { companyId: input.companyId, employeeId: input.employeeId, date: startDate },
        data: { status: "LEAVE", notes: "Leave approved" },
      });
    }

    const attachment = input.document
      ? await tx.fileAttachment.create({
          data: {
            companyId: input.companyId,
            employeeId: input.employeeId,
            uploadedById: input.requestedById,
            purpose: ATTACHMENT_PURPOSE.LEAVE_EVIDENCE,
            fileName: input.document.fileName,
            mimeType: input.document.mimeType,
            sizeBytes: input.document.sizeBytes,
            data: input.document.data,
          },
          select: { id: true },
        })
      : null;
    const created = await tx.leaveRequest.create({
      data: {
        companyId: input.companyId,
        employeeId: input.employeeId,
        leaveTypeId: leaveType.id,
        startDate,
        endDate,
        daysCount,
        reason: input.reason?.trim() || null,
        status: pending ? "PENDING" : "APPROVED",
        requestedById: input.requestedById,
        attachmentId: attachment?.id ?? null,
        ...(pending ? {} : { approvedById: input.requestedById, approvedAt: new Date() }),
      },
      include: { leaveType: { select: { id: true, name: true, code: true } } },
    });
    await applyLeaveBalanceChange(target, transition, daysCount, tx);
    if (!pending && !options.settleAbsentDay) await materializeApprovedLeave(tx, input.companyId, input.employeeId, leaveDayKeys(startDate, endDate).filter(day => !holidays.has(day.toISOString().slice(0, 10))));
    return { ok: true as const, request: created, leaveType };
  }, { isolationLevel: "ReadCommitted", timeout: 30_000 });
  if (!outcome.ok) return outcome;
  const { request, leaveType } = outcome;

  // Only a self-service request waits for someone (HR's own entry does not).
  if (request.status === "PENDING") {
    await notifyRequestCreated({ companyId: input.companyId, employeeId: input.employeeId, kind: "LEAVE", facts: { date: input.startYmd, endDate: input.endYmd, days: daysCount }, exclude: input.requestedById });
  }
  return { ok: true as const, request, leaveType };
}

/** English message for a leave request error (translated for Arabic screens in src/lib/server-errors.ts). */
export const LEAVE_REQUEST_ERROR_MESSAGES: Record<CreateLeaveRequestError, string> = {
  INVALID_DATE_RANGE: "End date must be on or after start date",
  LEAVE_TYPE_NOT_FOUND: "Leave type not found",
  OVERLAPPING_LEAVE_REQUEST: "This leave overlaps another pending or approved leave",
  INSUFFICIENT_LEAVE_BALANCE: "Not enough leave balance",
  ONLY_PUBLIC_HOLIDAYS: "Every day of this leave is a public holiday",
  DOCUMENT_REQUIRED: "This leave type needs a supporting document (for sick leave, the medical certificate)",
  PAYROLL_BUSY: PAYROLL_BUSY_MESSAGE,
  PERIOD_CLOSED: "Payroll for these dates is approved or locked. Ask payroll to review it before changing attendance",
  ABSENCE_NOT_ELIGIBLE: "This absence cannot be converted to a paid capped leave without a document",
};

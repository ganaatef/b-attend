import type { Prisma } from "@prisma/client";

/** Apply an approved leave to attendance and schedules in the same transaction as its balance. */
export async function materializeApprovedLeave(tx: Prisma.TransactionClient, companyId: string, employeeId: string, days: Date[]) {
  for (const date of days) {
    const schedule = await tx.schedule.findUnique({ where: { companyId_employeeId_date: { companyId, employeeId, date } }, select: { id: true, branchId: true } });
    const employee = schedule ? null : await tx.employee.findFirst({ where: { id: employeeId, companyId }, select: { branchId: true } });
    await tx.attendanceDay.upsert({
      where: { companyId_employeeId_date: { companyId, employeeId, date } },
      create: { companyId, employeeId, date, branchId: schedule?.branchId ?? employee?.branchId ?? null, scheduleId: schedule?.id ?? null, status: "LEAVE", notes: "Leave approved" },
      update: { status: "LEAVE", notes: "Leave approved", absenceKind: null, exceptionFlags: null },
    });
    if (schedule) await tx.schedule.update({ where: { id: schedule.id }, data: { status: "LEAVE", notes: "Leave approved" } });
  }
}

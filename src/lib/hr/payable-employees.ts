import type { Prisma } from "@prisma/client";

/** Everyone this month's run would pay: active, or left during the period. */
export const payableEmployeesWhere = (companyId: string, period: { start: Date; end: Date }): Prisma.EmployeeWhereInput => ({
  companyId,
  deletedAt: null,
  AND: [
    // Whoever left during the month is paid for the days they were here.
    { OR: [{ status: "ACTIVE" }, { status: "LEFT", endDate: { gte: period.start } }] },
    // Whoever starts after the closing day belongs to the next run.
    { NOT: { startDateConfirmed: true, startDate: { gt: period.end } } },
  ],
});


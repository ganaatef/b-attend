import { describe, expect, it } from "vitest";
import { payrollAttendanceChanged } from "@/lib/hr/payroll-approval";
import { companyPayRulesFrom } from "@/lib/hr/work-pay-rules";
import type { AttendanceSummary } from "@/lib/hr/payroll";
const summary: AttendanceSummary = { employeeId: "e", scheduledDays: 20, presentDays: 18, absentDays: 1, leaveDays: 1, offDays: 4, workedHours: 144, overtimeHours: 0, lateMinutes: 15, earlyLeaveMinutes: 0 };
describe("payroll attendance freshness", () => {
  it("accepts unchanged figures", () => expect(payrollAttendanceChanged(summary, summary, companyPayRulesFrom(null))).toBe(false));
  it("detects absence, leave, lateness and early-leave changes even if hours/presence are unchanged", () => {
    for (const changed of [{ absentDays: 2 }, { leaveDays: 0 }, { lateMinutes: 30 }, { earlyLeaveMinutes: 10 }, { offDays: 3 }, { scheduledDays: 21 }]) {
      expect(payrollAttendanceChanged(summary, { ...summary, ...changed }, companyPayRulesFrom(null))).toBe(true);
    }
  });
});

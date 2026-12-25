import { describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ updateMany: vi.fn(), findUniqueOrThrow: vi.fn(), planned: vi.fn(), unplanned: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { companySettings: { updateMany: mocks.updateMany, findUniqueOrThrow: mocks.findUniqueOrThrow }, attendanceDay: { createMany: vi.fn() } } }));
vi.mock("@/lib/time/tenant-zone", () => ({ getCompanyTimeZone: async () => "Africa/Cairo" }));
vi.mock("@/lib/attendance/engine", () => ({ markAbsentForPastScheduledDays: mocks.planned }));
vi.mock("@/lib/attendance/unscheduled-absence", () => ({ unscheduledAbsences: mocks.unplanned }));
import { recordAbsences } from "@/lib/attendance/record-absences";

describe("absence generation checkpoint", () => {
  it("releases just its own claim on failure, so the next request can retry", async () => {
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.findUniqueOrThrow.mockResolvedValue({ autoAbsenceFrom: new Date("2026-01-01T00:00:00Z") });
    mocks.planned.mockRejectedValueOnce(new Error("temporary read failure")).mockResolvedValueOnce({ marked: 2 });
    mocks.unplanned.mockResolvedValue([]);
    await expect(recordAbsences("co")).rejects.toThrow("temporary read failure");
    const claim = mocks.updateMany.mock.calls[0][0].data.absenceCheckedAt;
    expect(mocks.updateMany.mock.calls[1][0]).toEqual({ where: { companyId: "co", absenceCheckedAt: claim }, data: { absenceCheckedAt: null } });
    expect(await recordAbsences("co")).toEqual({ marked: 2 });
    expect(mocks.updateMany).toHaveBeenCalledTimes(3);
  });
});

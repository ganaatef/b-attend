import { describe, expect, it } from "vitest";
import { monthCellStatus } from "@/lib/attendance/team-month";
const base = {status:"ON_TIME", actualClockIn:new Date("2026-12-01T07:00:00Z"), actualClockOut:null, workedMinutes:0, overtimeMinutes:0, absenceKind:null};
describe("monthly matrix cell classification",()=>{
  it("does not invent absences for missing records or open shifts today",()=>{
    expect(monthCellStatus(undefined,undefined,"2026-12-01","2026-12-02",true)).toBe("NO_RECORD");
    expect(monthCellStatus(undefined,"SCHEDULED","2026-12-01","2026-12-02",true)).toBe("SCHEDULED");
    expect(monthCellStatus(base,undefined,"2026-12-02","2026-12-02",true)).toBe("ONGOING");
    expect(monthCellStatus(base,undefined,"2026-12-01","2026-12-02",true)).toBe("MISSING");
  });
  it("respects approved leave, rest, pending review and employment dates",()=>{
    expect(monthCellStatus({...base,status:"LEAVE"},undefined,"2026-12-01","2026-12-02",true)).toBe("LEAVE");
    expect(monthCellStatus(undefined,"OFF","2026-12-01","2026-12-02",true)).toBe("REST");
    expect(monthCellStatus({...base,status:"PENDING_APPROVAL"},undefined,"2026-12-01","2026-12-02",true)).toBe("PENDING");
    expect(monthCellStatus(base,undefined,"2026-12-01","2026-12-02",false)).toBe("NOT_EMPLOYED");
    expect(monthCellStatus({...base,actualClockOut:new Date("2026-12-01T15:00Z"),workedMinutes:480},undefined,"2026-12-01","2026-12-02",true)).toBe("WORKED");
  });
});

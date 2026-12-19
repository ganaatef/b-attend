import { describe, expect, it } from "vitest";

import { DEFAULT_WEEKEND_DAYS, WEEKDAY_NUMBERS, parseWeekendDays, serializeWeekendDays } from "@/lib/weekdays";

describe("weekly days off", () => {
  it("defaults new shifts to Friday only", () => {
    expect(DEFAULT_WEEKEND_DAYS).toBe("FRIDAY");
  });

  it("reads the stored comma-separated format", () => {
    expect(parseWeekendDays("FRIDAY,SATURDAY")).toEqual(["SATURDAY", "FRIDAY"]);
    expect(parseWeekendDays(" friday , saturday ,FRIDAY")).toEqual(["SATURDAY", "FRIDAY"]);
    expect(parseWeekendDays("")).toEqual([]);
    expect(parseWeekendDays(null)).toEqual([]);
  });

  it("drops unknown day names", () => {
    expect(parseWeekendDays("FRIDAY,FUNDAY")).toEqual(["FRIDAY"]);
  });

  it("writes the same format the rest of the app reads", () => {
    expect(serializeWeekendDays(["FRIDAY", "SATURDAY"])).toBe("SATURDAY,FRIDAY");
    expect(serializeWeekendDays(["FRIDAY"])).toBe("FRIDAY");
    expect(serializeWeekendDays([])).toBe("");
  });

  it("maps codes to Date.getDay numbers", () => {
    expect(WEEKDAY_NUMBERS.FRIDAY).toBe(5);
    expect(WEEKDAY_NUMBERS.SUNDAY).toBe(0);
  });
});

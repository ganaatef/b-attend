import { describe, expect, it } from "vitest";
import { buildChart, managersAbove, peopleUnder, type ChartPerson, type Lead } from "@/lib/org/reporting-chart";

const p = (id: string, over: Partial<ChartPerson> = {}): ChartPerson => ({ id, managerId: null, branchId: null, departmentId: null, divisionId: null, ...over });
const lead = (employeeId: string, over: { b?: string[]; d?: string[]; v?: string[] }): Lead => ({ employeeId, branchIds: new Set(over.b), departmentIds: new Set(over.d), divisionIds: new Set(over.v) });

describe("a restaurant chain", () => {
  // operations -> two area managers -> three branches -> staff
  const people = [
    p("ops", { branchId: "hq", divisionId: "opsDiv" }),
    p("area1", { managerId: "ops", branchId: "b1" }), p("area2", { managerId: "ops" }),
    p("bm1", { branchId: "b1" }), p("bm2", { branchId: "b2" }), p("bm3", { branchId: "b3" }),
    p("cook1", { branchId: "b1" }), p("cook2", { branchId: "b2" }), p("cook3", { branchId: "b3" }),
    p("accountant", { branchId: "hq" }),
  ];
  const leads = [lead("ops", { v: ["opsDiv"] }), lead("area1", { b: ["b1", "b2"] }), lead("area2", { b: ["b3", "b4"] }), lead("bm1", { b: ["b1"] }), lead("bm2", { b: ["b2"] }), lead("bm3", { b: ["b3"] })];
  const chart = buildChart(people, leads);

  it("puts staff under their branch manager, him under the area manager, him under operations", () => {
    expect(managersAbove(chart, "cook1")).toEqual(["bm1", "area1", "ops"]);
    expect(managersAbove(chart, "cook3")).toEqual(["bm3", "area2", "ops"]);
  });
  it("gives each level everyone below it and nobody else", () => {
    expect(peopleUnder(chart, "ops").sort()).toEqual(["area1", "area2", "bm1", "bm2", "bm3", "cook1", "cook2", "cook3"]);
    expect(peopleUnder(chart, "area1").sort()).toEqual(["bm1", "bm2", "cook1", "cook2"]);
    expect(peopleUnder(chart, "bm1")).toEqual(["cook1"]);
    expect(peopleUnder(chart, "cook1")).toEqual([]);
  });
  it("does not put an area manager posted at a branch under its branch manager", () => {
    expect(chart.bossOf.get("area1")).toBe("ops");
    expect(buildChart(people.map((x) => ({ ...x, managerId: null })), leads).bossOf.get("area1")).toBeUndefined();
  });
  it("staff of a branch without a manager go to the area manager", () => {
    const without = buildChart(people, leads.filter((l) => l.employeeId !== "bm2"));
    expect(without.bossOf.get("cook2")).toBe("area1");
  });
});

describe("other shapes", () => {
  it("chain only through chosen managers: a branch manager's staff reach the top", () => {
    const chart = buildChart([p("ceo"), p("area", { managerId: "ceo" }), p("bm", { managerId: "area", branchId: "b" }), p("x", { branchId: "b" })], [lead("bm", { b: ["b"] })]);
    expect(peopleUnder(chart, "ceo").sort()).toEqual(["area", "bm", "x"]);
  });
  it("a factory: department heads under the directorate manager, without branches", () => {
    const chart = buildChart(
      [p("dir", { divisionId: "prod" }), p("head", { departmentId: "line1", divisionId: "prod" }), p("w1", { departmentId: "line1", divisionId: "prod" }), p("w2", { divisionId: "prod" })],
      [lead("dir", { v: ["prod"] }), lead("head", { d: ["line1"] })], new Map([["line1", "prod"]]));
    expect(managersAbove(chart, "w1")).toEqual(["head", "dir"]);
    expect(chart.bossOf.get("w2")).toBe("dir");
  });
  it("a head of department posted at a branch does not hand his department to the branch manager", () => {
    const chart = buildChart([p("bm", { branchId: "b1" }), p("chef", { branchId: "b1", departmentId: "kitchen" }), p("cook", { branchId: "b2", departmentId: "kitchen" })], [lead("bm", { b: ["b1"] }), lead("chef", { d: ["kitchen"] })]);
    expect(chart.bossOf.get("cook")).toBe("chef");
    expect(chart.bossOf.get("chef")).toBeUndefined();
    expect(peopleUnder(chart, "bm")).toEqual([]);
  });
  it("two managers of one branch are peers", () => {
    const chart = buildChart([p("a", { branchId: "b" }), p("z", { branchId: "b" }), p("x", { branchId: "b" })], [lead("a", { b: ["b"] }), lead("z", { b: ["b"] })]);
    expect(chart.bossOf.get("a")).toBeUndefined();
    expect(chart.bossOf.get("z")).toBeUndefined();
    expect(chart.bossOf.get("x")).toBe("a");
  });
  it("never loops, whatever is stored", () => {
    const chart = buildChart([p("a", { managerId: "b" }), p("b", { managerId: "a" }), p("c", { managerId: "c" }), p("d", { managerId: "gone" })], []);
    expect(managersAbove(chart, "a").length + managersAbove(chart, "b").length).toBe(1);
    expect(chart.bossOf.get("c")).toBeUndefined();
    expect(chart.bossOf.get("d")).toBeUndefined();
  });
});

import { describe, expect, it, vi } from "vitest";
import { inboxDateWindow, readInboxCursor, writeInboxCursor, compareInboxRows } from "@/lib/approvals/inbox-filters";
import { decideInboxBatch } from "@/lib/approvals/inbox-batch";

describe("inbox filters", () => {
  it("uses tenant local midnight and an exclusive end, including month boundaries", () => {
    expect(inboxDateWindow("2026-03", "", "Africa/Cairo")).toEqual({ from: new Date("2026-02-28T22:00:00Z"), until: new Date("2026-03-31T22:00:00Z") });
    expect(inboxDateWindow("2026-04", "2026-03-04", "Africa/Cairo")).toEqual({ from: new Date("2026-03-03T22:00:00Z"), until: new Date("2026-03-04T22:00:00Z") });
    expect(inboxDateWindow("2026-13", "2026-02-30", "Africa/Cairo")).toEqual({});
  });
  it("rejects malformed cursors and provides a deterministic cross-model tie breaker", () => {
    const a = { createdAt: "2026-03-01T10:00:00.000Z", id: "same", kind: "CLOCK_FIX" as const };
    expect(readInboxCursor(writeInboxCursor(a))).toEqual(a);
    expect(readInboxCursor("invalid")).toBeUndefined();
    expect(compareInboxRows(a, { ...a, kind: "MISSION" })).toBeLessThan(0);
  });
  it("does not save a mixed-kind batch", async () => {
    const decide = vi.fn(async () => ({ ok: true as const }));
    const items = [{ kind: "LEAVE" as const, id: "a" }, { kind: "OVERTIME" as const, id: "b" }];
    expect(await decideInboxBatch(items, decide)).toEqual({ ok: 0, failed: items.map(i => ({ ...i, error: "MIXED_KIND" })) });
    expect(decide).not.toHaveBeenCalled();
  });
});

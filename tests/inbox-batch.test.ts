import { describe, it, expect, vi } from "vitest";
import { decideInboxBatch, INBOX_BATCH_LIMIT, type InboxDecision } from "@/lib/approvals/inbox-batch";
const items = (n: number): InboxDecision[] => Array.from({ length: n }, (_, i) => ({ kind: "LEAVE", id: String(i) }));
describe("approval inbox batch", () => {
  it("refuses an oversized batch without applying any hidden partial decisions", async () => {
    const decide = vi.fn(async () => ({ ok: true as const }));
    const result = await decideInboxBatch(items(INBOX_BATCH_LIMIT + 1), decide);
    expect(result.ok).toBe(0);
    expect(result.failed).toHaveLength(INBOX_BATCH_LIMIT + 1);
    expect(result.failed.every(item => item.error === "BATCH_LIMIT")).toBe(true);
    expect(decide).not.toHaveBeenCalled();
  });
  it("accounts for every request and exposes distinct failure reasons", async () => {
    const result = await decideInboxBatch(items(3), async item => {
      if (item.id === "1") return { ok: false, error: "OUT_OF_SCOPE" };
      if (item.id === "2") throw new Error("database interrupted");
      return { ok: true };
    });
    expect(result).toEqual({ ok: 1, failed: [
      { kind: "LEAVE", id: "1", error: "OUT_OF_SCOPE" },
      { kind: "LEAVE", id: "2", error: "UNEXPECTED" },
    ] });
  });
  it("does not decide the same request twice", async () => {
    const item = items(1)[0];
    const decide = vi.fn(async () => ({ ok: true as const }));
    expect(await decideInboxBatch([item, item], decide)).toEqual({ ok: 1, failed: [{ ...item, error: "DUPLICATE_REQUEST" }] });
    expect(decide).toHaveBeenCalledTimes(1);
  });
});

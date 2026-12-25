/** One request per row; never silently omit items beyond the supported limit. */
export const INBOX_BATCH_LIMIT = 100;
export const INBOX_KINDS = ["OVERTIME", "LEAVE", "ADVANCE", "SWAP", "CLOCK_FIX", "MISSION", "DEVICE"] as const;
export type InboxDecision = { kind: typeof INBOX_KINDS[number]; id: string };
export type InboxFailure = InboxDecision & { error: string };
export const inboxKey = (item: InboxDecision) => `${item.kind}:${item.id}`;

export async function decideInboxBatch(
  items: InboxDecision[],
  decide: (item: InboxDecision) => Promise<{ ok: true } | { ok: false; error: string }>,
): Promise<{ ok: number; failed: InboxFailure[] }> {
  if (items.length > INBOX_BATCH_LIMIT) {
    return { ok: 0, failed: items.map(item => ({ ...item, error: "BATCH_LIMIT" })) };
  }
  if (new Set(items.map(item => item.kind)).size > 1) {
    return { ok: 0, failed: items.map(item => ({ ...item, error: "MIXED_KIND" })) };
  }
  let ok = 0;
  const failed: InboxFailure[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const key = inboxKey(item);
    if (seen.has(key)) { failed.push({ ...item, error: "DUPLICATE_REQUEST" }); continue; }
    seen.add(key);
    if (!INBOX_KINDS.includes(item.kind) || typeof item.id !== "string" || !item.id) {
      failed.push({ ...item, error: "INVALID_REQUEST" });
      continue;
    }
    try {
      const result = await decide(item);
      if (result.ok) ok++;
      else failed.push({ ...item, error: result.error });
    } catch {
      failed.push({ ...item, error: "UNEXPECTED" });
    }
  }
  return { ok, failed };
}

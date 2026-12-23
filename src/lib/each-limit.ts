/** Runs `work` for every item, a few at a time. The first failure stops the rest. */
export async function eachLimit<T>(items: readonly T[], limit: number, work: (item: T) => Promise<unknown>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      try { await work(item); } catch (error) { next = items.length; throw error; }
    }
  }));
}

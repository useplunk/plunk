/**
 * Repeat a bounded write (a DELETE or UPDATE limited by a subselect) until a batch comes back
 * short, pausing between batches so a large cleanup does not crowd out live sending. Returns
 * the total rows changed.
 */
export async function inBatches(
  batchSize: number,
  runBatch: () => Promise<number>,
  {pauseMs = 100, onBatch}: {pauseMs?: number; onBatch?: (totalSoFar: number) => Promise<void> | void} = {},
): Promise<number> {
  let total = 0;

  for (;;) {
    const changed = await runBatch();
    total += changed;

    if (changed < batchSize) {
      return total;
    }

    await onBatch?.(total);
    await new Promise(resolve => setTimeout(resolve, pauseMs));
  }
}

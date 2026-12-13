import { setImmediate as yieldToRequests } from "node:timers/promises";

type Queue = { running: number; waiting: (() => void)[] };

// On `globalThis`: the start-up warm-up runs in its own bundle (instrumentation.ts), the pages in theirs, and both share one limit.
const store = globalThis as { backgroundWarmQueue?: Queue };

/**
 * Runs `task` as background work: at most `limit` tasks at a time over the whole server, each started only after the
 * requests already waiting had their turn. A request never waits on this queue; only the warm-up does. Pass leaf reads
 * only: a task that queues another task can hold every slot and wait for itself.
 */
export async function inBackground<T>(limit: number, task: () => Promise<T>): Promise<T> {
  const queue = (store.backgroundWarmQueue ??= { running: 0, waiting: [] });
  while (queue.running >= limit) await new Promise<void>((resolve) => queue.waiting.push(resolve));
  queue.running += 1;
  try {
    await yieldToRequests();
    return await task();
  } finally {
    queue.running -= 1;
    queue.waiting.shift()?.();
  }
}

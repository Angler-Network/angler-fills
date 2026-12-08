import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

const reads = new AsyncLocalStorage<Date[]>();

/**
 * Records when a Coingecko answer was produced upstream. The fetch goes through the Next data cache, so an answer served
 * now can be up to `COINGECKO_CACHE_SECONDS` older; the `Date` header of the response is kept with the cached answer and
 * is the time Coingecko sent it. A response with no readable `Date` records nothing: the answer then counts as read when
 * it was served.
 */
export function recordReadTime(response: Response): void {
  const stored = reads.getStore();
  if (stored === undefined) return;
  const header = Date.parse(response.headers.get("date") ?? "");
  if (!Number.isNaN(header)) stored.push(new Date(header));
}

/**
 * Runs the reads of one answer and returns the time of the oldest upstream answer among them: the figures are as old
 * as that. Null when none was fetched (demo mode reads recordings).
 */
export async function collectReadTime<T>(run: () => Promise<T>): Promise<{ value: T; upstreamReadAt: Date | null }> {
  const times: Date[] = [];
  const value = await reads.run(times, run);
  const oldest = times.length === 0 ? null : new Date(Math.min(...times.map((time) => time.getTime())));
  return { value, upstreamReadAt: oldest };
}

import { BusyError } from "@/lib/api/errors/busy-error";
import { MS_PER_MINUTE, MS_PER_SECOND } from "@/lib/shared/time";

const WINDOW_MS = 60 * MS_PER_MINUTE;

/**
 * At most `maxPerHour` uncached reads in any hour, for all clients together: each costs Coingecko and Angler calls on the
 * shared key, and a per-client limit does not bound many clients. `admit` throws a `BusyError` that says in minutes
 * when the oldest read leaves the hour, and makes no read.
 */
export function createUncachedLimit(maxPerHour: number, now: () => number = Date.now): () => void {
  const starts: number[] = [];
  return () => {
    const time = now();
    while (starts.length > 0 && (starts[0] as number) <= time - WINDOW_MS) starts.shift();
    if (starts.length >= maxPerHour) {
      const waitMs = (starts[0] as number) + WINDOW_MS - time;
      const minutes = Math.max(1, Math.ceil(waitMs / MS_PER_MINUTE));
      throw new BusyError(`The gauge is busy. Try again in ${minutes} min.`, Math.ceil(waitMs / MS_PER_SECOND));
    }
    starts.push(time);
  };
}

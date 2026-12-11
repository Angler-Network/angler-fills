import type { Provenance } from "./provenance";
import { MS_PER_SECOND } from "./time";

/** How many cache times old a live read may be before the page calls it stale. */
const STALE_AFTER_CACHE_TIMES = 2;

type Read = Pick<Provenance, "readAt" | "mode" | "cacheSeconds">;

/**
 * The age in seconds of a live read that is older than twice its cache time, else null. A page that refreshes every
 * half cache time never gets there unless a refresh fails or the tab slept. A recording and a read with no cache time
 * are never stale.
 */
export function staleAgeSeconds(read: Read, nowMs: number): number | null {
  if (read.mode !== "live" || read.cacheSeconds === null || read.cacheSeconds === 0) return null;
  const ageSeconds = (nowMs - Date.parse(read.readAt)) / MS_PER_SECOND;
  return ageSeconds > read.cacheSeconds * STALE_AFTER_CACHE_TIMES ? ageSeconds : null;
}

/** The read that was made last, so one old answer next to a new one does not make the page stale. */
export function newestRead<T extends Pick<Provenance, "readAt">>(reads: readonly (T | undefined)[]): T | undefined {
  let newest: T | undefined;
  for (const read of reads) {
    if (read !== undefined && (newest === undefined || Date.parse(read.readAt) > Date.parse(newest.readAt))) {
      newest = read;
    }
  }
  return newest;
}

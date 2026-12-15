import type { Provenance } from "../provenance";
import { MS_PER_SECOND } from "../time";

/** How many cache times old a live read may be before the page calls it stale. */
const STALE_AFTER_CACHE_TIMES = 2;

/** An answer as the page holds it: what it says about itself, and when this browser received it. */
export type SeenRead = {
  provenance: Pick<Provenance, "readAt" | "servedAt" | "mode" | "cacheSeconds">;
  /** Browser time (ms) the answer arrived. */
  receivedAt: number;
};

/**
 * How old the figures are now, in seconds. The age at the moment the server answered comes from the server's own
 * clock (`servedAt` minus `readAt`); the browser adds only the time since the answer arrived, so a browser clock that
 * is minutes off does not move it. An answer with no `servedAt` falls back to the browser's clock.
 */
export function readAgeSeconds({ provenance, receivedAt }: SeenRead, nowMs: number): number {
  const answeredAt = provenance.servedAt === undefined ? receivedAt : Date.parse(provenance.servedAt);
  const atAnswer = Math.max(0, (answeredAt - Date.parse(provenance.readAt)) / MS_PER_SECOND);
  return atAnswer + Math.max(0, (nowMs - receivedAt) / MS_PER_SECOND);
}

/**
 * The age in seconds of a live read that is older than twice its cache time, else null. A page that refreshes every
 * half cache time never gets there unless a refresh fails or the tab slept. A recording and a read with no cache time
 * are never stale.
 */
export function staleAgeSeconds(seen: SeenRead, nowMs: number): number | null {
  const { mode, cacheSeconds } = seen.provenance;
  if (mode !== "live" || cacheSeconds === null || cacheSeconds === 0) return null;
  const age = readAgeSeconds(seen, nowMs);
  return age > cacheSeconds * STALE_AFTER_CACHE_TIMES ? age : null;
}

/** The read that was made last, so one old answer next to a new one does not make the page stale. */
export function newestRead(reads: readonly (SeenRead | undefined)[]): SeenRead | undefined {
  let newest: SeenRead | undefined;
  for (const read of reads) {
    if (
      read !== undefined &&
      (newest === undefined || Date.parse(read.provenance.readAt) > Date.parse(newest.provenance.readAt))
    ) {
      newest = read;
    }
  }
  return newest;
}

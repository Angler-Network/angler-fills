import { formatAge } from "./format-age";
import type { Provenance } from "./provenance";
import { formatUtcClock, formatUtcSecond } from "./report/view/format-time";
import { MS_PER_SECOND } from "./time";

type ReadTime = Pick<Provenance, "readAt" | "mode">;

/** "read 15:03:15 UTC" for a live read, "recorded 2026-12-08 13:06:35 UTC" for a recording: never a recording as now. */
export function readStampText({ readAt, mode }: ReadTime): string {
  const readSeconds = Date.parse(readAt) / MS_PER_SECOND;
  return mode === "demo" ? `recorded ${formatUtcSecond(readSeconds)}` : `read ${formatUtcClock(readSeconds)}`;
}

/**
 * The stamp with the age of a live read: "read 15:03:15 UTC (12 s ago)". A recording has no age. A read time after the
 * browser's clock (the clock is behind the server's) has no age either: "0 s ago" would be a guess.
 */
export function readTimeText(read: ReadTime, nowMs: number): string {
  const stamp = readStampText(read);
  if (read.mode === "demo") return stamp;
  const ageSeconds = nowMs / MS_PER_SECOND - Date.parse(read.readAt) / MS_PER_SECOND;
  return ageSeconds < 0 ? stamp : `${stamp} (${formatAge(ageSeconds)})`;
}

/** How much older than its read time a figure can be, or null when nothing is cached. */
export function cacheText(cacheSeconds: number | null): string | null {
  return cacheSeconds === null ? null : `cache up to ${cacheSeconds} s`;
}

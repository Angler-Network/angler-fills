import { formatDuration, formatRelativeTime } from "./format";
import type { Provenance } from "./provenance";
import { formatUtcClock, formatUtcMinute, formatUtcSecond } from "./report/view/format-time";
import { MS_PER_SECOND } from "./time";

type ReadTime = Pick<Provenance, "readAt" | "newestReadAt" | "mode">;

/**
 * "read 15:03:15 UTC" for a live read, "recorded 2026-12-08 13:06:35 UTC" for a recording: never a recording as now.
 * Figures read at different times say both ends: "read 15:02:40 to 15:03:15 UTC".
 */
export function readStampText(read: ReadTime): string {
  const readSeconds = Date.parse(read.readAt) / MS_PER_SECOND;
  if (read.mode === "demo") return `recorded ${formatUtcSecond(readSeconds)}`;
  const newestSeconds = newestReadSeconds(read);
  if (newestSeconds === null) return `read ${formatUtcClock(readSeconds)}`;
  return `read ${formatUtcClock(readSeconds).replace(" UTC", "")} to ${formatUtcClock(newestSeconds)}`;
}

/** The newest read time in unix seconds when it differs from `readAt` by a whole second, else null. */
function newestReadSeconds({ readAt, newestReadAt }: ReadTime): number | null {
  if (newestReadAt === undefined) return null;
  const newest = Date.parse(newestReadAt) / MS_PER_SECOND;
  return Math.floor(newest) === Math.floor(Date.parse(readAt) / MS_PER_SECOND) ? null : newest;
}

/**
 * The stamp with the age of a live read: "read 15:03:15 UTC (12 s ago)". With two read times the age is the oldest one's
 * and says so: "read 15:02:40 to 15:03:15 UTC (oldest 47 s ago)". A recording has no age. A read time after the
 * browser's clock (the clock is behind the server's) has no age either: "0 s ago" would be a guess. A caller that knows
 * the age without the browser's clock (`readAgeSeconds`) passes it.
 */
export function readTimeText(read: ReadTime, nowMs: number, knownAgeSeconds?: number): string {
  const stamp = readStampText(read);
  if (read.mode === "demo") return stamp;
  const ageSeconds = knownAgeSeconds ?? nowMs / MS_PER_SECOND - Date.parse(read.readAt) / MS_PER_SECOND;
  if (ageSeconds < 0) return stamp;
  const oldest = newestReadSeconds(read) === null ? "" : "oldest ";
  return `${stamp} (${oldest}${formatRelativeTime(ageSeconds)})`;
}

/**
 * The time on a source chip: how long ago a live read was made ("3 min ago"), and for a recording the minute it was
 * made, never an age. The age is the one `readAgeSeconds` gives, which does not depend on the browser's clock being
 * right, so the chip and the stale notice agree.
 */
export function chipTimeText(read: Pick<Provenance, "readAt" | "mode">, ageSeconds: number): string {
  if (read.mode === "demo") return `recorded ${formatUtcMinute(Date.parse(read.readAt) / MS_PER_SECOND)}`;
  return formatRelativeTime(ageSeconds);
}

/** How much older than its read time a figure can be, or null when nothing is cached. */
export function cacheText(cacheSeconds: number | null): string | null {
  return cacheSeconds === null ? null : `cache up to ${formatDuration(cacheSeconds)}`;
}

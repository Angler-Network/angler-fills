import type { UtcHours } from "@/lib/headline/keep-warm-env";
import { MS_PER_DAY, MS_PER_SECOND, SECONDS_PER_HOUR } from "@/lib/shared/time";

const MS_PER_HOUR = SECONDS_PER_HOUR * MS_PER_SECOND;

/** Twice in each life of a kept answer: the new one replaces it while it still has half its life left. */
const REFRESHES_PER_LIFE = 2;

/** How often an answer kept for `cacheSeconds` is read again, so it is replaced before it expires. */
export function refreshEveryMs(cacheSeconds: number): number {
  return (cacheSeconds * MS_PER_SECOND) / REFRESHES_PER_LIFE;
}

export function inUtcHours(now: Date, { from, to }: UtcHours): boolean {
  const hour = now.getUTCHours();
  return hour >= from && hour < to;
}

/** Milliseconds until the next refresh: `everyMs` within the hours, else until they start again. */
export function nextRefreshDelayMs(now: Date, everyMs: number, hours: UtcHours): number {
  if (inUtcHours(now, hours)) return everyMs;
  const dayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const startToday = dayStart + hours.from * MS_PER_HOUR;
  const start = now.getTime() < startToday ? startToday : startToday + MS_PER_DAY;
  return start - now.getTime();
}

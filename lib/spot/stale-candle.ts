import { SECONDS_PER_MINUTE } from "@/lib/shared/time";

/** Seconds from the start of the newest candle to the time the figures were read. */
function ageSeconds(newestCandleTime: number, readAt: string): number {
  return Date.parse(readAt) / 1000 - newestCandleTime;
}

/**
 * The age of the newest candle at the read, in whole minutes, when it is older than the limit: a pool that has not
 * traded for that long shows an old last close, which is not the price of now. Null when it is not stale. A candle
 * exactly at the limit is not stale.
 */
export function staleCandleMinutes(newestCandleTime: number, readAt: string, staleAfterSeconds: number): number | null {
  const age = ageSeconds(newestCandleTime, readAt);
  return Number.isFinite(age) && age > staleAfterSeconds ? Math.floor(age / SECONDS_PER_MINUTE) : null;
}

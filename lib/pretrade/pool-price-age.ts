import { formatUtcMinute } from "@/lib/report/view/format-time";
import { HOURS_PER_DAY, MINUTES_PER_HOUR, MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/time";
import type { PricePool } from "./api";

const MINUTES_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR;

/** Whole minutes in the largest two units: "42 min", "2 h 6 min", "1 d 3 h". */
function spanText(totalMinutes: number): string {
  if (totalMinutes < MINUTES_PER_HOUR) return `${totalMinutes} min`;
  if (totalMinutes < MINUTES_PER_DAY)
    return `${Math.floor(totalMinutes / MINUTES_PER_HOUR)} h ${totalMinutes % MINUTES_PER_HOUR} min`;
  const hours = Math.floor((totalMinutes % MINUTES_PER_DAY) / MINUTES_PER_HOUR);
  return `${Math.floor(totalMinutes / MINUTES_PER_DAY)} d ${hours} h`;
}

/**
 * How old a pool price is: the pool price is its last trade, and the newest minute candle shows when that was. The age
 * counts to the time the prices were read, so a recording keeps its own age and never reads as now.
 */
export function poolPriceAgeText(pool: PricePool, readAt: string): string {
  if (pool.newestCandleTime === null) return "age unknown, no candles read for this pool";
  const readSeconds = Date.parse(readAt) / MS_PER_SECOND;
  const minutes = Math.max(0, Math.floor((readSeconds - pool.newestCandleTime) / SECONDS_PER_MINUTE));
  return `newest 1m candle ${formatUtcMinute(pool.newestCandleTime)}, ${spanText(minutes)} before the read`;
}

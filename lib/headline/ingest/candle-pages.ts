import type { Ohlcv } from "@/lib/coingecko/ohlcv";
import type { MinuteCandle } from "@/lib/report/types";

export type CandleSpan = {
  /** Oldest first, one per minute. */
  candles: MinuteCandle[];
  /** Unix seconds of the oldest candle read. Null when there is none. */
  coveredFrom: number | null;
  /** Unix seconds of the newest candle read: the end of the span, which can be before the end of the window. */
  coveredTo: number | null;
  /** True when the history ended, or the pages ran out, before the start of the window. */
  cut: boolean;
  /** Why the read stopped: the window start was reached, the page limit ended it, or the pool has no earlier candle. */
  stoppedBy: CandleStop;
};

export type CandleStop = "window_start" | "page_limit" | "history_start";

function toMinuteCandle({ time, open, high, low, close }: Ohlcv["candles"][number]): MinuteCandle {
  return { timestamp: time, open, high, low, close };
}

/**
 * Reads minute candles backwards from `end` (unix seconds), one page at a time with `loadPage(before)`, which answers with
 * the candles before `before`. A page ends at its oldest candle, and the next one starts there, so a pool that trades
 * less than once a minute reaches further back with the same number of pages. Stops at the start of the window, at
 * `maxPages`, at an empty page, or when a page moves no further back.
 */
export async function collectCandlePages(
  end: number,
  windowStart: number,
  maxPages: number,
  loadPage: (before: number) => Promise<Ohlcv | null>,
): Promise<CandleSpan> {
  const byTime = new Map<number, MinuteCandle>();
  let before = end;
  let stoppedBy: CandleStop = "page_limit";
  for (let read = 0; read < maxPages; read += 1) {
    const page = await loadPage(before);
    const oldest = page?.candles[0]?.time;
    if (page === null || oldest === undefined) {
      stoppedBy = "history_start";
      break;
    }
    for (const candle of page.candles) if (!byTime.has(candle.time)) byTime.set(candle.time, toMinuteCandle(candle));
    if (oldest <= windowStart) {
      stoppedBy = "window_start";
      break;
    }
    if (oldest >= before) {
      stoppedBy = "history_start";
      break;
    }
    before = oldest;
  }
  const candles = [...byTime.values()].sort((a, b) => a.timestamp - b.timestamp);
  const coveredFrom = candles[0]?.timestamp ?? null;
  const coveredTo = candles.at(-1)?.timestamp ?? null;
  return { candles, coveredFrom, coveredTo, cut: coveredFrom === null || coveredFrom > windowStart, stoppedBy };
}

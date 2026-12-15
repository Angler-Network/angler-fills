import type { MinuteCandle } from "@/lib/shared/market/candle";
import { type MinuteWindow, ohlcvSchema, planMinuteWindows } from "@/lib/coingecko/endpoints/ohlcv";
import { getOrNull } from "@/lib/coingecko/get-or-null";
import { mapLimit } from "@/lib/shared/async/map-limit";
import type { TokenSide } from "@/lib/spot/api";
import { HOLDING_MINUTES_MAX } from "@/lib/headline/types";
import { candlePageRequest } from "./requests";
import type { Get } from "./read-market";

export type CandleRead = {
  /** Oldest first, one per minute. */
  candles: MinuteCandle[];
  /** Unix seconds of the oldest candle read. Null when there is none. */
  coveredFrom: number | null;
  /** Unix seconds of the newest candle read. Null when there is none. */
  coveredTo: number | null;
  /** Windows the headlines need, and how many of them the call budget let the read make. */
  windows: { planned: number; read: number };
};

/**
 * The fewest candle windows that cover every headline: `chartMarginMinutes` before the ingest time, and after it the
 * entry lookup (`gapMinutes`), the longest holding time, the exit lookup (`gapMinutes`) and the margin again. A window
 * does not depend on the rule's own holding time, so the recorder's windows serve every rule of the demo. Headlines
 * that are close share one call (`planMinuteWindows`).
 */
export function planHeadlineWindows(
  ingestedAt: readonly number[],
  gapMinutes: number,
  chartMarginMinutes: number,
): MinuteWindow[] {
  const after = HOLDING_MINUTES_MAX + 2 * gapMinutes + chartMarginMinutes;
  return planMinuteWindows(ingestedAt, chartMarginMinutes, after);
}

/** The newest `maxCalls` windows: the run keeps the headlines it can still price and says how many it left out. */
export function newestWindows(windows: readonly MinuteWindow[], maxCalls: number): MinuteWindow[] {
  return [...windows].sort((a, b) => b.beforeTimestamp - a.beforeTimestamp).slice(0, maxCalls);
}

type WindowRead = {
  poolAddress: string;
  side: TokenSide;
  network: string;
  concurrency: number;
};

/** Reads each window with one call, `concurrency` at a time, and joins the candles. A window Coingecko has no series for is empty. */
export async function readCandleWindows(
  planned: readonly MinuteWindow[],
  maxCalls: number,
  { poolAddress, side, network, concurrency }: WindowRead,
  get: Get,
): Promise<CandleRead> {
  const windows = newestWindows(planned, maxCalls);
  const pages = await mapLimit(windows, concurrency, ({ beforeTimestamp, limit }) =>
    getOrNull(get(candlePageRequest(network, { poolAddress, side, before: beforeTimestamp, limit }), ohlcvSchema)),
  );
  const byTime = new Map<number, MinuteCandle>();
  for (const page of pages) {
    for (const { time, open, high, low, close } of page?.candles ?? []) {
      if (!byTime.has(time)) byTime.set(time, { timestamp: time, open, high, low, close });
    }
  }
  const candles = [...byTime.values()].sort((a, b) => a.timestamp - b.timestamp);
  return {
    candles,
    coveredFrom: candles[0]?.timestamp ?? null,
    coveredTo: candles.at(-1)?.timestamp ?? null,
    windows: { planned: planned.length, read: windows.length },
  };
}

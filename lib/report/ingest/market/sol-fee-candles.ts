import type { MinuteCandle } from "@/lib/shared/market/candle";
import type { Ohlcv } from "@/lib/coingecko/endpoints/ohlcv";
import { marketPrice } from "../../../shared/market/market-price";
import type { SolPool } from "../../types";

export function toMinuteCandles(ohlcv: Ohlcv | null): MinuteCandle[] {
  return (ohlcv?.candles ?? []).map(({ time, open, high, low, close }) => ({
    timestamp: time,
    open,
    high,
    low,
    close,
  }));
}

export type SolFeeCandles = { solPool: SolPool | null; solCandles: MinuteCandle[] };

/**
 * The SOL candles that price one swap's network fee: those of the first pool, in rank order and at most `maxPools`
 * of them, that has a price within the gap limit of the swap. The report and the fixture recorder both call this, so
 * the recorder records exactly the candles the report reads, in the same order. Without a priced pool the swap has
 * no SOL price.
 */
export async function readSolFeeCandles(
  rankedPools: readonly SolPool[],
  maxPools: number,
  swapTimestamp: number,
  gapMinutes: number,
  readCandles: (pool: SolPool) => Promise<Ohlcv | null>,
): Promise<SolFeeCandles> {
  for (const solPool of rankedPools.slice(0, maxPools)) {
    const solCandles = toMinuteCandles(await readCandles(solPool));
    if (marketPrice(solCandles, swapTimestamp, gapMinutes) !== null) return { solPool, solCandles };
  }
  return { solPool: null, solCandles: [] };
}

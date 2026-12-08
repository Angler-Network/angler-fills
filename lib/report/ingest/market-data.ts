import "server-only";
import type { z } from "zod";
import type { Ohlcv } from "@/lib/coingecko/ohlcv";
import { ohlcvSchema } from "@/lib/coingecko/ohlcv";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { type Pool, poolSchema } from "@/lib/coingecko/pool";
import { swapMarketRequests } from "@/lib/coingecko/report-requests";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import type { AppConfig } from "@/lib/config";
import type { MinuteCandle, Swap, SwapMarketData } from "../types";
import { cachedGet, type ReadCache } from "./request-cache";

const HTTP_NOT_FOUND = 404;

/** A 404 means Coingecko has no such pool or series: the swap then has no market price. Any other failure stops the report. */
async function getOrNull<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof CoingeckoError && error.kind === "http" && error.status === HTTP_NOT_FOUND) return null;
    throw error;
  }
}

function toMinuteCandles(ohlcv: Ohlcv | null): MinuteCandle[] {
  return (ohlcv?.candles ?? []).map(({ time, open, high, low, close }) => ({
    timestamp: time,
    open,
    high,
    low,
    close,
  }));
}

/** The pool's base and quote candles are USD prices of its two tokens: pick the series of the token the wallet traded. */
function seriesOf(pool: Pool | null, token: string, base: MinuteCandle[], quote: MinuteCandle[]): MinuteCandle[] {
  if (pool?.baseToken.address === token) return base;
  if (pool?.quoteToken.address === token) return quote;
  return [];
}

/**
 * Everything the cost of one swap needs from Coingecko. The SOL candles are read for every swap that has a fee,
 * because any swap of a transaction can end up carrying it (see `assignFeeCarriers`).
 */
export async function readSwapMarketData(swap: Swap, config: AppConfig, cache: ReadCache): Promise<SwapMarketData> {
  const requests = swapMarketRequests(config.coingecko.network, swap, {
    gapMinutes: config.marketPriceMaxGapMinutes,
    solMint: config.solMint,
  });
  const get = <T>(request: CoingeckoRequest, schema: z.ZodType<T>) =>
    getOrNull(cachedGet(cache, request, schema, config));

  const pool = await get(requests.pool, poolSchema);
  const [base, quote, sol] = await Promise.all([
    pool === null ? null : get(requests.baseCandles, ohlcvSchema),
    pool === null ? null : get(requests.quoteCandles, ohlcvSchema),
    swap.networkFeeLamports === null ? null : get(requests.solCandles, ohlcvSchema),
  ]);
  const baseCandles = toMinuteCandles(base);
  const quoteCandles = toMinuteCandles(quote);
  return {
    soldCandles: seriesOf(pool, swap.sold.address, baseCandles, quoteCandles),
    boughtCandles: seriesOf(pool, swap.bought.address, baseCandles, quoteCandles),
    solCandles: toMinuteCandles(sol),
    poolLiquidityUsd: pool?.reserveInUsd ?? null,
  };
}

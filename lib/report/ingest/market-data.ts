import "server-only";
import type { z } from "zod";
import type { Ohlcv } from "@/lib/coingecko/ohlcv";
import { ohlcvSchema } from "@/lib/coingecko/ohlcv";
import { type Pool, poolListSchema, poolSchema } from "@/lib/coingecko/pool";
import { solCandlesRequest, solPoolsRequest, swapMarketRequests } from "@/lib/coingecko/report-requests";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import type { AppConfig } from "@/lib/config";
import type { MinuteCandle, SolPool, Swap, SwapMarketData } from "../types";
import { getOrNull } from "./get-or-null";
import { cachedGet, type ReadCache } from "./request-cache";
import { chooseSolFeePool } from "./sol-fee-pool";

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

/** The pool list is read once per report. Without a qualifying pool (or without the list) the fee has no SOL price. */
async function readSolPool(config: AppConfig, cache: ReadCache): Promise<SolPool | null> {
  const request = solPoolsRequest(config.coingecko.network, config.solMint);
  const pools = await getOrNull(cachedGet(cache, request, poolListSchema, config));
  return pools === null ? null : chooseSolFeePool(pools, config.solMint, config.quoteAssetAddresses);
}

/**
 * Everything the cost of one swap needs from Coingecko. The SOL pool and its candles are read for every swap that
 * has a fee, because any swap of a transaction can end up carrying it (see `assignFeeCarriers`).
 */
export async function readSwapMarketData(swap: Swap, config: AppConfig, cache: ReadCache): Promise<SwapMarketData> {
  const requests = swapMarketRequests(config.coingecko.network, swap, {
    gapMinutes: config.marketPriceMaxGapMinutes,
  });
  const get = <T>(request: CoingeckoRequest, schema: z.ZodType<T>) =>
    getOrNull(cachedGet(cache, request, schema, config));

  const pool = await get(requests.pool, poolSchema);
  const solPool = swap.networkFeeLamports === null ? null : await readSolPool(config, cache);
  const [base, quote, sol] = await Promise.all([
    pool === null ? null : get(requests.baseCandles, ohlcvSchema),
    pool === null ? null : get(requests.quoteCandles, ohlcvSchema),
    solPool === null
      ? null
      : get(
          solCandlesRequest(config.coingecko.network, swap, {
            gapMinutes: config.marketPriceMaxGapMinutes,
            solMint: config.solMint,
            solPoolAddress: solPool.address,
          }),
          ohlcvSchema,
        ),
  ]);
  const baseCandles = toMinuteCandles(base);
  const quoteCandles = toMinuteCandles(quote);
  return {
    soldCandles: seriesOf(pool, swap.sold.address, baseCandles, quoteCandles),
    boughtCandles: seriesOf(pool, swap.bought.address, baseCandles, quoteCandles),
    solCandles: toMinuteCandles(sol),
    solPool,
    poolLiquidityUsd: pool?.reserveInUsd ?? null,
  };
}

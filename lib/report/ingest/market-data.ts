import "server-only";
import type { z } from "zod";
import { ohlcvSchema } from "@/lib/coingecko/ohlcv";
import { type Pool, poolListSchema, poolSchema } from "@/lib/coingecko/pool";
import { solCandlesRequest, solPoolsRequest, swapMarketRequests } from "@/lib/coingecko/report-requests";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import type { AppConfig } from "@/lib/config";
import type { MinuteCandle, SolPool, Swap, SwapMarketData } from "../types";
import { getOrNull } from "@/lib/coingecko/get-or-null";
import { cachedGet, type ReadCache } from "./request-cache";
import { readSolFeeCandles, type SolFeeCandles, toMinuteCandles } from "./sol-fee-candles";
import { rankSolFeePools } from "./sol-fee-pool";

/** The pool's base and quote candles are USD prices of its two tokens: pick the series of the token the wallet traded. */
function seriesOf(pool: Pool | null, token: string, base: MinuteCandle[], quote: MinuteCandle[]): MinuteCandle[] {
  if (pool?.baseToken.address === token) return base;
  if (pool?.quoteToken.address === token) return quote;
  return [];
}

/** The pool list is read once per report. Without a qualifying pool (or without the list) the fee has no SOL price. */
async function readSolPools(config: AppConfig, cache: ReadCache): Promise<SolPool[]> {
  const request = solPoolsRequest(config.coingecko.network, config.solMint);
  const pools = await getOrNull(cachedGet(cache, request, poolListSchema, config));
  return pools === null ? [] : rankSolFeePools(pools, config.solMint, config.quoteAssetAddresses);
}

async function readSolFee(swap: Swap, config: AppConfig, cache: ReadCache): Promise<SolFeeCandles> {
  const gapMinutes = config.marketPriceMaxGapMinutes;
  return readSolFeeCandles(
    await readSolPools(config, cache),
    config.report.solFeePoolFallbacks,
    swap.timestamp,
    gapMinutes,
    (solPool) =>
      getOrNull(
        cachedGet(
          cache,
          solCandlesRequest(config.coingecko.network, swap, {
            gapMinutes,
            solMint: config.solMint,
            solPoolAddress: solPool.address,
          }),
          ohlcvSchema,
          config,
        ),
      ),
  );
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
  const [base, quote, solFee] = await Promise.all([
    pool === null ? null : get(requests.baseCandles, ohlcvSchema),
    pool === null ? null : get(requests.quoteCandles, ohlcvSchema),
    swap.networkFeeLamports === null ? null : readSolFee(swap, config, cache),
  ]);
  const baseCandles = toMinuteCandles(base);
  const quoteCandles = toMinuteCandles(quote);
  return {
    soldCandles: seriesOf(pool, swap.sold.address, baseCandles, quoteCandles),
    boughtCandles: seriesOf(pool, swap.bought.address, baseCandles, quoteCandles),
    solCandles: solFee?.solCandles ?? [],
    solPool: solFee?.solPool ?? null,
    poolLiquidityUsd: pool?.reserveInUsd ?? null,
    poolTokens:
      pool === null ? [] : [pool.baseToken, pool.quoteToken].map(({ address, symbol }) => ({ address, symbol })),
  };
}

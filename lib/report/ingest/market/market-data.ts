import type { MinuteCandle } from "@/lib/shared/market/candle";
import "server-only";
import type { z } from "zod";
import { ohlcvSchema } from "@/lib/coingecko/endpoints/ohlcv";
import { type Pool, poolListSchema, poolSchema } from "@/lib/coingecko/endpoints/pool";
import { poolRequest } from "@/lib/coingecko/endpoints/pool-details";
import { poolCandlesRequest, solPoolsRequest } from "@/lib/coingecko/endpoints/report-requests";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import type { AppConfig } from "@/lib/config/config";
import type { SolPool, Swap, SwapMarketData } from "../../types";
import { getOrNull } from "@/lib/coingecko/get-or-null";
import { poolCandlePlan, solCandlePlan } from "./candle-plan";
import { cachedGet, type ReadCache } from "../cache/request-cache";
import { readSolFeeCandles, type SolFeeCandles, toMinuteCandles } from "./sol-fee-candles";
import { rankSolFeePools } from "../../../shared/market/sol-fee-pool";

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

async function readSolFee(swap: Swap, plan: MarketPlan, config: AppConfig, cache: ReadCache): Promise<SolFeeCandles> {
  return readSolFeeCandles(
    await readSolPools(config, cache),
    config.report.solFeePoolFallbacks,
    swap.timestamp,
    config.marketPriceMaxGapMinutes,
    (solPool) =>
      getOrNull(
        cachedGet(
          cache,
          poolCandlesRequest(
            config.coingecko.network,
            { poolAddress: solPool.address, token: config.solMint },
            plan.sol(swap.timestamp),
          ),
          ohlcvSchema,
          config,
        ),
      ),
  );
}

/** The candle windows of the whole report, so the swaps of one pool share their reads. */
export type MarketPlan = {
  pool: ReturnType<typeof poolCandlePlan>;
  sol: ReturnType<typeof solCandlePlan>;
};

export function marketPlan(swaps: readonly Swap[], gapMinutes: number): MarketPlan {
  return { pool: poolCandlePlan(swaps, gapMinutes), sol: solCandlePlan(swaps, gapMinutes) };
}

/**
 * Everything the cost of one swap needs from Coingecko. The SOL pool and its candles are read for every swap that
 * has a fee, because any swap of a transaction can end up carrying it (see `assignFeeCarriers`). A read the call
 * budget does not allow fails with a `budget` error, and the swap is not priced.
 */
export async function readSwapMarketData(
  swap: Swap,
  plan: MarketPlan,
  config: AppConfig,
  cache: ReadCache,
): Promise<SwapMarketData> {
  const network = config.coingecko.network;
  const get = <T>(request: CoingeckoRequest, schema: z.ZodType<T>) =>
    getOrNull(cachedGet(cache, request, schema, config));
  const candles = (token: "base" | "quote") =>
    get(poolCandlesRequest(network, { poolAddress: swap.poolAddress, token }, plan.pool(swap)), ohlcvSchema);

  const pool = await get(poolRequest(network, swap.poolAddress), poolSchema);
  const [base, quote, solFee] = await Promise.all([
    pool === null ? null : candles("base"),
    pool === null ? null : candles("quote"),
    swap.networkFeeLamports === null ? null : readSolFee(swap, plan, config, cache),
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

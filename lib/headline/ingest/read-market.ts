import type { z } from "zod";
import { poolRuleOf } from "@/lib/spot/env";
import { coinRequest, coinSchema, type Coin } from "@/lib/coingecko/endpoints/coin";
import { ohlcvSchema } from "@/lib/coingecko/endpoints/ohlcv";
import type { Pool } from "@/lib/coingecko/endpoints/pool";
import { solPoolsRequest } from "@/lib/coingecko/endpoints/report-requests";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import { tokenPoolsRequest, tokenPoolsSchema } from "@/lib/coingecko/endpoints/token-pools";
import type { AppConfig } from "@/lib/config/config";
import { getOrNull } from "@/lib/coingecko/get-or-null";
import { rankSolFeePools } from "@/lib/shared/market/sol-fee-pool";
import { parseDecimal } from "@/lib/shared/money";
import { deepestPool, mainPool } from "@/lib/spot/pools/main-pool";
import { stockOfMint, type TokenizedStock } from "@/lib/headline/stocks";
import { tokenSide } from "@/lib/spot/pools/pools";
import { candlePageRequest } from "./requests";

/** One Coingecko read. The route passes the client, the recorder a function that also writes the fixture. */
export type Get = <T>(request: CoingeckoRequest, schema: z.ZodType<T>) => Promise<T>;

type SolPrice = {
  priceUsd: string;
  /** Unix seconds of the candle the price is the close of. */
  candleTime: number;
  pool: { address: string; name: string };
};

export type { SolPrice };

const NEWEST_ONLY = 1;

/** The close of the newest minute candle of the first ranked SOL pool that has one, as the report ranks the pools. */
export async function readSolPrice(config: AppConfig, end: number, get: Get): Promise<SolPrice | null> {
  const network = config.coingecko.network;
  const pools = await getOrNull(get(solPoolsRequest(network, config.solMint), tokenPoolsSchema));
  const ranked = rankSolFeePools(pools ?? [], config.solMint, config.quoteAssetAddresses);
  for (const ranking of ranked.slice(0, config.report.solFeePoolFallbacks)) {
    const pool = pools?.find((candidate) => candidate.address === ranking.address);
    if (pool === undefined) continue;
    const request = candlePageRequest(network, {
      poolAddress: pool.address,
      side: tokenSide(pool, config.solMint),
      before: end,
      limit: NEWEST_ONLY,
    });
    const latest = (await getOrNull(get(request, ohlcvSchema)))?.candles.at(-1);
    if (latest !== undefined && parseDecimal(latest.close).gt(0)) {
      return { priceUsd: latest.close, candleTime: latest.time, pool: ranking };
    }
  }
  return null;
}

export type TokenRead = {
  /** The token's main pool (`mainPool`): the chart's and the swap card's. */
  pool: Pool;
  /** Set when no pool had a listed coin on the other side and the first pool was taken. */
  poolNotice: string | undefined;
  /** The pool the cost is estimated on (`deepestPool`), else the main pool when no pool qualifies. */
  costPool: Pool;
  costPoolIs: "deepest" | "main";
  token: { address: string; symbol: string; coinId: string | undefined; stock: TokenizedStock | undefined };
  /**
   * The listed coin, whose name the news is matched on. Null when Coingecko links the token to no coin, knows none, or the
   * token is the native mint (matched on its symbol) or a tokenized stock (matched on its company), which need no coin.
   */
  coin: Coin | null;
};

/**
 * The token's main pool and the listed coin whose name its news is matched on: the part of the backtest read that the
 * armed rule's poll repeats. Null when Coingecko lists no pool for the token.
 */
export async function readTokenCoin(tokenAddress: string, config: AppConfig, get: Get): Promise<TokenRead | null> {
  const pools = await getOrNull(get(tokenPoolsRequest(config.coingecko.network, { tokenAddress }), tokenPoolsSchema));
  const { pool, notice: poolNotice } = mainPool(pools ?? [], tokenAddress, poolRuleOf(config.spot));
  if (pool === undefined) return null;
  const deepest = deepestPool(pools ?? [], tokenAddress, config.spot.maxLiquidityToVolume);
  const token = tokenSide(pool, tokenAddress) === "quote" ? pool.quoteToken : pool.baseToken;
  const coinId = token.coingeckoCoinId;
  const stock = stockOfMint(config.headline.tokenizedStocks, token.address);
  const needsCoin = coinId !== undefined && tokenAddress !== config.solMint && stock === undefined;
  const coin = !needsCoin ? null : await getOrNull(get(coinRequest(coinId), coinSchema));
  return {
    pool,
    poolNotice,
    costPool: deepest ?? pool,
    costPoolIs: deepest === undefined ? "main" : "deepest",
    token: { address: token.address, symbol: token.symbol, coinId, stock },
    coin,
  };
}

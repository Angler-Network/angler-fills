import type { z } from "zod";
import { coinRequest, coinSchema, type Coin } from "@/lib/coingecko/coin";
import { ohlcvSchema } from "@/lib/coingecko/ohlcv";
import type { Pool } from "@/lib/coingecko/pool";
import { solPoolsRequest } from "@/lib/coingecko/report-requests";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import { tokenPoolsRequest, tokenPoolsSchema } from "@/lib/coingecko/token-pools";
import type { AppConfig } from "@/lib/config";
import { getOrNull } from "@/lib/report/ingest/get-or-null";
import { rankSolFeePools } from "@/lib/report/ingest/sol-fee-pool";
import { parseDecimal } from "@/lib/money";
import { defaultPool, tokenSide } from "@/lib/spot/pools";
import { MS_PER_SECOND } from "@/lib/time";
import { type CandleSpan, collectCandlePages } from "./candle-pages";
import { candlePageRequest } from "./requests";
import type { HeadlineWindow } from "./window";

/** One Coingecko read. The route passes the client, the recorder a function that also writes the fixture. */
export type Get = <T>(request: CoingeckoRequest, schema: z.ZodType<T>) => Promise<T>;

type SolPrice = {
  priceUsd: string;
  /** Unix seconds of the candle the price is the close of. */
  candleTime: number;
  pool: { address: string; name: string };
};

export type HeadlineMarket = {
  /** The spot screen's default pool (`defaultPool`). */
  pool: Pool;
  /** Set when no pool had a listed coin on the other side and the first pool was taken. */
  poolNotice: string | undefined;
  token: { address: string; symbol: string; coinId: string | undefined };
  /**
   * The listed coin, whose name the news is matched on. Null when Coingecko links the token to no coin, knows none, or the
   * token is the native mint, which is matched on its symbol and needs no coin.
   */
  coin: Coin | null;
  candles: CandleSpan;
  /** Null when no SOL pool has a price: the network fee is then left out. */
  sol: SolPrice | null;
};

const NEWEST_ONLY = 1;

/** The close of the newest minute candle of the first ranked SOL pool that has one, as the report ranks the pools. */
async function readSolPrice(config: AppConfig, end: number, get: Get): Promise<SolPrice | null> {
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

export type TokenRead = Pick<HeadlineMarket, "pool" | "poolNotice" | "token" | "coin">;

/**
 * The token's default pool and the listed coin whose name its news is matched on: the part of the backtest read that the
 * armed rule's poll repeats. Null when Coingecko lists no pool for the token.
 */
export async function readTokenCoin(tokenAddress: string, config: AppConfig, get: Get): Promise<TokenRead | null> {
  const pools = await getOrNull(get(tokenPoolsRequest(config.coingecko.network, { tokenAddress }), tokenPoolsSchema));
  const { pool, notice: poolNotice } = defaultPool(pools ?? [], tokenAddress);
  if (pool === undefined) return null;
  const token = tokenSide(pool, tokenAddress) === "quote" ? pool.quoteToken : pool.baseToken;
  const coinId = token.coingeckoCoinId;
  const needsCoin = coinId !== undefined && tokenAddress !== config.solMint;
  const coin = !needsCoin ? null : await getOrNull(get(coinRequest(coinId), coinSchema));
  return { pool, poolNotice, token: { address: token.address, symbol: token.symbol, coinId }, coin };
}

/**
 * Everything a backtest reads from Coingecko for one token, with the requests built here and nowhere else: the token's
 * pools (the first is the main pool), the name of its listed coin, the pool's minute candles in pages back from the end
 * of the window, and the SOL price for the network fee. Null when Coingecko lists no pool for the token.
 */
export async function readHeadlineMarket(
  tokenAddress: string,
  window: HeadlineWindow,
  config: AppConfig,
  get: Get,
): Promise<HeadlineMarket | null> {
  const found = await readTokenCoin(tokenAddress, config, get);
  if (found === null) return null;
  const { pool } = found;
  const network = config.coingecko.network;
  const side = tokenSide(pool, tokenAddress);
  const end = Math.floor(window.to.getTime() / MS_PER_SECOND);
  const start = Math.floor(window.from.getTime() / MS_PER_SECOND);

  const candles = await collectCandlePages(end, start, config.headline.candlePages, (before) =>
    getOrNull(get(candlePageRequest(network, { poolAddress: pool.address, side, before }), ohlcvSchema)),
  );
  const sol = await readSolPrice(config, end, get);
  return { ...found, candles, sol };
}

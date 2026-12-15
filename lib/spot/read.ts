import "server-only";
import { coingeckoProvenance } from "@/lib/coingecko/provenance";
import { readRecordedTokens } from "@/lib/coingecko/recording/manifest";
import { collectReadTime } from "@/lib/coingecko/read-time";
import { getPoolOhlcv, type PoolOhlcvArgs } from "@/lib/coingecko/endpoints/pool-ohlcv";
import { searchPools } from "@/lib/coingecko/endpoints/search-pools";
import { tokenPools } from "@/lib/coingecko/endpoints/token-pools";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/shared/time";
import type { CandlesAnswer, PoolsAnswer } from "./api";
import { withScaledUnits } from "./pools/scaled-pools";
import { readScaledPricing } from "./pools/scaled-pricing";

export const POOLS_SOURCE = { source: "token pools", endpoint: "/onchain/networks/{network}/tokens/{token}/pools" };
const SEARCH_SOURCE = { source: "pool search", endpoint: "/onchain/search/pools" };
const CANDLES_SOURCE = {
  source: "pool OHLCV",
  endpoint: "/onchain/networks/{network}/pools/{pool}/ohlcv/{timeframe}",
};

export async function readTokenPools(
  tokenAddress: string,
  config: AppConfig = getConfig(),
  now: Date = new Date(),
): Promise<PoolsAnswer> {
  const [{ value: pools, upstreamReadAt }, pricing] = await Promise.all([
    collectReadTime(() => tokenPools({ tokenAddress }, config)),
    readScaledPricing(tokenAddress, config),
  ]);
  return {
    provenance: await coingeckoProvenance(config, POOLS_SOURCE, now, upstreamReadAt),
    thinPoolLiquidityUsd: config.report.minPoolLiquidityUsd,
    maxLiquidityToVolume: config.spot.maxLiquidityToVolume,
    activeTradeShare: config.spot.activeTradeShare,
    pools: withScaledUnits(
      pools,
      tokenAddress,
      pricing,
      config.scaledUi.unitTolerancePercent,
      Math.floor(now.getTime() / MS_PER_SECOND),
    ),
  };
}

/** The demo recorded each search by the token's symbol, and a fixture is named by its exact query: "jup" finds "JUP". */
async function recordedQuery(query: string): Promise<string> {
  const lower = query.toLowerCase();
  const recorded = (await readRecordedTokens()).find((token) => token.symbol.toLowerCase() === lower);
  return recorded?.symbol ?? query;
}

export async function readSearch(
  query: string,
  config: AppConfig = getConfig(),
  now: Date = new Date(),
): Promise<PoolsAnswer> {
  const asked = config.demoMode ? await recordedQuery(query) : query;
  const { value: pools, upstreamReadAt } = await collectReadTime(() => searchPools({ query: asked }, config));
  return {
    provenance: await coingeckoProvenance(config, SEARCH_SOURCE, now, upstreamReadAt),
    thinPoolLiquidityUsd: config.report.minPoolLiquidityUsd,
    maxLiquidityToVolume: config.spot.maxLiquidityToVolume,
    activeTradeShare: config.spot.activeTradeShare,
    pools,
  };
}

export async function readCandles(
  args: PoolOhlcvArgs,
  config: AppConfig = getConfig(),
  now: Date = new Date(),
): Promise<CandlesAnswer> {
  const { value, upstreamReadAt } = await collectReadTime(() => getPoolOhlcv(args, config));
  return {
    provenance: await coingeckoProvenance(config, CANDLES_SOURCE, now, upstreamReadAt),
    staleAfterSeconds: config.spot.staleCandleMinutes[args.timeframe] * SECONDS_PER_MINUTE,
    candles: value.candles,
  };
}

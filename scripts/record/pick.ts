import { parseDecimal } from "@/lib/shared/money";
import { networkPoolsRequest, networkPoolsSchema } from "@/lib/coingecko/endpoints/network-pools";
import type { Pool } from "@/lib/coingecko/endpoints/pool";
import { poolTradesRequest, poolTradesSchema } from "@/lib/coingecko/endpoints/pool-trades";
import { trendingPoolsRequest, trendingPoolsSchema } from "@/lib/coingecko/endpoints/trending-pools";
import { reportWalletTradesRequest, walletWindow, type WalletWindow } from "@/lib/coingecko/endpoints/report-requests";
import { type WalletTrade, walletTradesSchema } from "@/lib/coingecko/endpoints/wallet-trades";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import type { AppConfig } from "@/lib/config/config";
import {
  MIN_LONG_TAIL_POOL_LIQUIDITY_USD,
  MIN_POOL_LIQUIDITY_USD,
  POOL_TRADES_MIN_VOLUME_USD,
  POOL_TRADES_PER_PAGE,
  POOL_RANK_SORT,
  POOL_TRADES_PERIOD,
  TOP_POOL_COUNT,
  TRENDING_POOL_COUNT,
  TRENDING_POOL_DURATION,
  WALLET_MAX_PAGES,
} from "./criteria";
import type { Recorder } from "./recorder";
import {
  countLongTailSwaps,
  hasLongTailSwap,
  isDemoWallet,
  preferFit,
  rankCandidates,
  summarizeWallet,
  uniquePools,
  type WalletSummary,
} from "./stages/wallet";

export type PickedWallet = {
  address: string;
  window: WalletWindow;
  trades: WalletTrade[];
  summary: WalletSummary;
  longTailSwaps: number;
  candidatesChecked: number;
};

type WalletRead = Awaited<ReturnType<typeof readWalletPages>>;

// Both tokens must be listed coins on Coingecko, so a look-alike token never reaches the demo.
function isDeepListedPool(pool: Pool, minLiquidityUsd: number): boolean {
  return (
    pool.reserveInUsd !== null &&
    parseDecimal(pool.reserveInUsd).gte(minLiquidityUsd) &&
    pool.baseToken.coingeckoCoinId !== undefined &&
    pool.quoteToken.coingeckoCoinId !== undefined
  );
}

/** Most traded pools of the network that are deep enough to have usable candles. */
export async function pickPools(recorder: Recorder, config: AppConfig): Promise<Pool[]> {
  const request = networkPoolsRequest(config.coingecko.network, { sort: POOL_RANK_SORT });
  const pools = await recorder.record(request, networkPoolsSchema);
  const deep = pools.filter((pool) => isDeepListedPool(pool, MIN_POOL_LIQUIDITY_USD));
  if (deep.length === 0)
    throw new Error(`No ${config.coingecko.network} pool has ${MIN_POOL_LIQUIDITY_USD} USD of liquidity.`);
  return deep.slice(0, TOP_POOL_COUNT);
}

/** Trending pools of the network above the long-tail liquidity floor. Only their trades are read, so nothing is recorded. */
export async function pickTrendingPools(recorder: Recorder, config: AppConfig): Promise<Pool[]> {
  const request = trendingPoolsRequest(config.coingecko.network, { duration: TRENDING_POOL_DURATION });
  const { data: pools } = await recorder.fetch(request, trendingPoolsSchema);
  return pools.filter((pool) => isDeepListedPool(pool, MIN_LONG_TAIL_POOL_LIQUIDITY_USD)).slice(0, TRENDING_POOL_COUNT);
}

export async function readWalletPages(
  recorder: Recorder,
  config: AppConfig,
  address: string,
  window: WalletWindow,
  includeAnomalous: boolean,
  maxPages = WALLET_MAX_PAGES,
) {
  const trades: WalletTrade[] = [];
  const pages: { request: CoingeckoRequest; body: unknown }[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const request = reportWalletTradesRequest(config.coingecko.network, { address, window, includeAnomalous, cursor });
    const { data, body } = await recorder.fetch(request, walletTradesSchema);
    trades.push(...data.trades);
    pages.push({ request, body });
    if (data.nextCursor === null) return { trades, pages, complete: true };
    cursor = data.nextCursor;
  }
  return { trades, pages, complete: false };
}

/** The recent trades of each pool, and the current liquidity of each pool: the wallets that traded in them are the candidates. */
export async function samplePoolTrades(recorder: Recorder, config: AppConfig, pools: Pool[]) {
  const samples = [];
  const poolLiquidity = new Map<string, string>();
  for (const pool of uniquePools(pools)) {
    if (pool.reserveInUsd !== null) poolLiquidity.set(pool.address, pool.reserveInUsd);
    const request = poolTradesRequest(config.coingecko.network, {
      poolAddress: pool.address,
      tradingPeriod: POOL_TRADES_PERIOD,
      minVolumeUsd: POOL_TRADES_MIN_VOLUME_USD,
      perPage: POOL_TRADES_PER_PAGE,
    });
    samples.push((await recorder.fetch(request, poolTradesSchema)).data);
  }
  return { samples, poolLiquidity };
}

/**
 * Wallets seen in the sampled pools are candidates, fewest trades first. A candidate fits when its last 29 days of swaps
 * look like a person: a few dozen swaps, two tokens, two dexes. The first fit with a long-tail swap wins; with none,
 * the first fit does.
 */
export async function pickWallet(
  recorder: Recorder,
  config: AppConfig,
  pools: Pool[],
  now: Date,
): Promise<PickedWallet> {
  const { samples, poolLiquidity } = await samplePoolTrades(recorder, config, pools);
  const candidates = rankCandidates(samples);
  const window = walletWindow(now);
  let checked = 0;
  let best: { address: string; read: WalletRead; longTailSwaps: number } | undefined;
  for (const address of candidates) {
    checked += 1;
    const read = await readWalletPages(recorder, config, address, window, false);
    if (!isDemoWallet(summarizeWallet(read.trades), read.complete)) continue;
    const longTailSwaps = countLongTailSwaps(read.trades, poolLiquidity, config.quoteAssetAddresses);
    best = preferFit(best, { address, read, longTailSwaps });
    if (hasLongTailSwap(best)) break;
  }
  if (best === undefined) {
    throw new Error(`None of ${checked} candidate wallets fits the demo rules (see scripts/record/criteria.ts).`);
  }
  const { address, read, longTailSwaps } = best;
  for (const page of read.pages) await recorder.save(page.request, page.body);
  return {
    address,
    window,
    trades: read.trades,
    summary: summarizeWallet(read.trades),
    longTailSwaps,
    candidatesChecked: checked,
  };
}

/** The same swaps with anomalous ones included, so the report can say how many it left out. */
export async function recordAnomalousVariant(
  recorder: Recorder,
  config: AppConfig,
  wallet: PickedWallet,
): Promise<void> {
  const read = await readWalletPages(recorder, config, wallet.address, wallet.window, true);
  for (const page of read.pages) await recorder.save(page.request, page.body);
}

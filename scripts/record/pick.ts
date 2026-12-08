import { networkPoolsRequest, networkPoolsSchema } from "@/lib/coingecko/network-pools";
import type { Pool } from "@/lib/coingecko/pool";
import { poolTradesRequest, poolTradesSchema } from "@/lib/coingecko/pool-trades";
import { type WalletTrade, walletTradesRequest, walletTradesSchema } from "@/lib/coingecko/wallet-trades";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import type { AppConfig } from "@/lib/config";
import {
  MIN_POOL_LIQUIDITY_USD,
  POOL_TRADES_MIN_VOLUME_USD,
  POOL_TRADES_PER_PAGE,
  POOL_TRADES_PERIOD,
  TOP_POOL_COUNT,
  WALLET_MAX_PAGES,
  WALLET_TRADES_PER_PAGE,
  WALLET_WINDOW_DAYS,
} from "./criteria";
import type { Recorder } from "./recorder";
import { isDemoWallet, rankCandidates, summarizeWallet, type WalletSummary } from "./wallet";

const MS_PER_DAY = 86_400_000;
const ISO_MINUTE_LENGTH = "YYYY-MM-DDTHH:MM".length;

export type WalletWindow = { from: string; to: string };
export type PickedWallet = {
  address: string;
  window: WalletWindow;
  trades: WalletTrade[];
  summary: WalletSummary;
  candidatesChecked: number;
};

/** Most traded pools of the network that are deep enough to have usable candles. */
export async function pickPools(recorder: Recorder, config: AppConfig): Promise<Pool[]> {
  const request = networkPoolsRequest(config.coingecko.network, { sort: "h24_volume_usd_desc" });
  const pools = await recorder.record(request, networkPoolsSchema);
  const deep = pools.filter(
    (pool) => pool.reserveInUsd !== null && Number(pool.reserveInUsd) >= MIN_POOL_LIQUIDITY_USD,
  );
  if (deep.length === 0)
    throw new Error(`No ${config.coingecko.network} pool has ${MIN_POOL_LIQUIDITY_USD} USD of liquidity.`);
  return deep.slice(0, TOP_POOL_COUNT);
}

function walletWindow(now: Date): WalletWindow {
  const format = (date: Date) => date.toISOString().slice(0, ISO_MINUTE_LENGTH);
  return { from: format(new Date(now.getTime() - WALLET_WINDOW_DAYS * MS_PER_DAY)), to: format(now) };
}

async function readWalletPages(
  recorder: Recorder,
  config: AppConfig,
  address: string,
  window: WalletWindow,
  includeAnomalous: boolean,
) {
  const trades: WalletTrade[] = [];
  const pages: { request: CoingeckoRequest; body: unknown }[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < WALLET_MAX_PAGES; page += 1) {
    const request = walletTradesRequest(config.coingecko.network, {
      address,
      ...window,
      includeAnomalous: includeAnomalous || undefined,
      cursor,
      perPage: WALLET_TRADES_PER_PAGE,
    });
    const { data, body } = await recorder.fetch(request, walletTradesSchema);
    trades.push(...data.trades);
    pages.push({ request, body });
    if (data.nextCursor === null) return { trades, pages, complete: true };
    cursor = data.nextCursor;
  }
  return { trades, pages, complete: false };
}

/**
 * Wallets that traded in several top pools are candidates. A candidate is the demo wallet when its last 29 days of swaps
 * look like a person: a few dozen swaps, two tokens, two dexes.
 */
export async function pickWallet(
  recorder: Recorder,
  config: AppConfig,
  pools: Pool[],
  now: Date,
): Promise<PickedWallet> {
  const samples = [];
  for (const pool of pools) {
    const request = poolTradesRequest(config.coingecko.network, {
      poolAddress: pool.address,
      tradingPeriod: POOL_TRADES_PERIOD,
      minVolumeUsd: POOL_TRADES_MIN_VOLUME_USD,
      perPage: POOL_TRADES_PER_PAGE,
    });
    samples.push(await recorder.record(request, poolTradesSchema));
  }
  const candidates = rankCandidates(samples);
  const window = walletWindow(now);
  let checked = 0;
  for (const address of candidates) {
    checked += 1;
    const read = await readWalletPages(recorder, config, address, window, false);
    const summary = summarizeWallet(read.trades);
    if (!isDemoWallet(summary, read.complete)) continue;
    for (const page of read.pages) await recorder.save(page.request, page.body);
    return { address, window, trades: read.trades, summary, candidatesChecked: checked };
  }
  throw new Error(`None of ${checked} candidate wallets fits the demo rules (see scripts/record/criteria.ts).`);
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

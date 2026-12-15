import { parseDecimal } from "@/lib/shared/money";
import type { PoolTrade } from "@/lib/coingecko/endpoints/pool-trades";
import type { WalletTrade } from "@/lib/coingecko/endpoints/wallet-trades";
import {
  LONG_TAIL_POOL_LIQUIDITY_USD,
  MAJORS_MAX_SAMPLED,
  MAJORS_MAX_SWAPS,
  MAJORS_MIN_DAYS,
  MAJORS_MIN_SAMPLED,
  MAJORS_MIN_SHARE,
  MAJORS_MIN_SWAPS,
  MAJORS_POOL_LIQUIDITY_USD,
  MAX_SWAPS,
  MAX_WALLET_CANDIDATES,
  MIN_DEXES,
  MIN_LONG_TAIL_SWAPS,
  MIN_SWAPS,
  MIN_TOKENS,
} from "../criteria";

export type WalletSummary = { swaps: number; tokens: number; dexes: number };

/**
 * Tokens are counted without the wallet's most traded token, its counter asset (SOL or a stablecoin),
 * so a wallet that only swaps one memecoin against SOL counts one token, not two.
 */
export function summarizeWallet(trades: WalletTrade[]): WalletSummary {
  const uses = new Map<string, number>();
  for (const trade of trades) {
    for (const address of new Set([trade.fromTokenAddress, trade.toTokenAddress])) {
      uses.set(address, (uses.get(address) ?? 0) + 1);
    }
  }
  const counterAsset = [...uses.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const tokens = [...uses.keys()].filter((address) => address !== counterAsset).length;
  return { swaps: trades.length, tokens, dexes: new Set(trades.map((trade) => trade.poolDex)).size };
}

export function isDemoWallet(summary: WalletSummary, allPagesRead: boolean): boolean {
  return (
    allPagesRead &&
    summary.swaps >= MIN_SWAPS &&
    summary.swaps <= MAX_SWAPS &&
    summary.tokens >= MIN_TOKENS &&
    summary.dexes >= MIN_DEXES
  );
}

/**
 * Swaps that show what the report is for: a token outside the quote assets, in a pool whose liquidity is known and low.
 * `poolLiquidity` maps a pool address to its current liquidity in USD; a pool missing from it counts as unknown, not thin.
 */
export function countLongTailSwaps(
  trades: WalletTrade[],
  poolLiquidity: ReadonlyMap<string, string>,
  quoteAssets: readonly string[],
): number {
  return trades.filter((trade) => {
    const liquidity = poolLiquidity.get(trade.poolAddress);
    const hasOtherToken = ![trade.fromTokenAddress, trade.toTokenAddress].every((address) =>
      quoteAssets.includes(address),
    );
    return hasOtherToken && liquidity !== undefined && parseDecimal(liquidity).lt(LONG_TAIL_POOL_LIQUIDITY_USD);
  }).length;
}

/**
 * Wallets with the fewest trades in the sample first (least bot-like), then the ones seen in more pools.
 * Top pools are mostly bots, and a bot shows up in many of them, so pool count alone ranks bots first.
 */
export function rankCandidates(samples: { trades: PoolTrade[] }[]): string[] {
  const seen = new Map<string, { pools: number; trades: number }>();
  for (const sample of samples) {
    const inThisPool = new Map<string, number>();
    for (const trade of sample.trades) {
      if (!trade.isAnomalous) inThisPool.set(trade.txFromAddress, (inThisPool.get(trade.txFromAddress) ?? 0) + 1);
    }
    for (const [address, count] of inThisPool) {
      const entry = seen.get(address) ?? { pools: 0, trades: 0 };
      seen.set(address, { pools: entry.pools + 1, trades: entry.trades + count });
    }
  }
  return [...seen.entries()]
    .sort((a, b) => a[1].trades - b[1].trades || b[1].pools - a[1].pools)
    .slice(0, MAX_WALLET_CANDIDATES)
    .map(([address]) => address);
}

/** A pool listed in both the top and the trending lists is sampled once. */
export function uniquePools<T extends { address: string }>(pools: readonly T[]): T[] {
  return [...new Map(pools.map((pool) => [pool.address, pool])).values()];
}

export function hasLongTailSwap(fit: { longTailSwaps: number }): boolean {
  return fit.longTailSwaps >= MIN_LONG_TAIL_SWAPS;
}

/** The first fit wins, unless a later one has a long-tail swap and the best so far has none. */
export function preferFit<T extends { longTailSwaps: number }>(best: T | undefined, next: T): T {
  if (best === undefined) return next;
  return !hasLongTailSwap(best) && hasLongTailSwap(next) ? next : best;
}

const SECONDS_PER_DAY = 86_400;

/**
 * A swing trader of majors: a few dozen swaps spread over several days, nearly all of them in pools of at least
 * `MAJORS_POOL_LIQUIDITY_USD`. `poolLiquidity` maps a pool address to its current liquidity; a pool missing from it is not a major's.
 */
export function isMajorsTrader(
  trades: readonly WalletTrade[],
  poolLiquidity: ReadonlyMap<string, string>,
  allPagesRead: boolean,
): boolean {
  if (!allPagesRead || trades.length < MAJORS_MIN_SWAPS || trades.length > MAJORS_MAX_SWAPS) return false;
  const days = new Set(trades.map((trade) => Math.floor(trade.timestamp / SECONDS_PER_DAY)));
  const inMajorPools = trades.filter((trade) => {
    const liquidity = poolLiquidity.get(trade.poolAddress);
    return liquidity !== undefined && parseDecimal(liquidity).gte(MAJORS_POOL_LIQUIDITY_USD);
  }).length;
  return days.size >= MAJORS_MIN_DAYS && parseDecimal(String(inMajorPools)).div(trades.length).gte(MAJORS_MIN_SHARE);
}

/** A high-frequency wallet has at least as many swaps in the window as one report reads. */
export function isHighFrequency(swaps: number, reportMaxTrades: number): boolean {
  return swaps >= reportMaxTrades;
}

/** The busiest wallets of the sample first: where `rankCandidates` looks for a person, this looks for a bot. */
export function rankBusiest(samples: { trades: PoolTrade[] }[]): string[] {
  const counts = new Map<string, number>();
  for (const sample of samples) {
    for (const trade of sample.trades) {
      if (!trade.isAnomalous) counts.set(trade.txFromAddress, (counts.get(trade.txFromAddress) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_WALLET_CANDIDATES)
    .map(([address]) => address);
}

/** Wallets seen a few times in the sample, the most seen first: active, not yet a bot. Where a person's one-off swap cannot be a swing trader. */
export function rankRegulars(samples: { trades: PoolTrade[] }[]): string[] {
  const counts = new Map<string, number>();
  for (const sample of samples) {
    for (const trade of sample.trades) {
      if (!trade.isAnomalous) counts.set(trade.txFromAddress, (counts.get(trade.txFromAddress) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= MAJORS_MIN_SAMPLED && count <= MAJORS_MAX_SAMPLED)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_WALLET_CANDIDATES)
    .map(([address]) => address);
}

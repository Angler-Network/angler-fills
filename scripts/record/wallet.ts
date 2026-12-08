import { parseDecimal } from "@/lib/money";
import type { PoolTrade } from "@/lib/coingecko/pool-trades";
import type { WalletTrade } from "@/lib/coingecko/wallet-trades";
import {
  LONG_TAIL_POOL_LIQUIDITY_USD,
  MAX_SWAPS,
  MAX_WALLET_CANDIDATES,
  MIN_DEXES,
  MIN_LONG_TAIL_SWAPS,
  MIN_SWAPS,
  MIN_TOKENS,
} from "./criteria";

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

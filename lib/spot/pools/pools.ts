import { parseDecimal } from "@/lib/shared/money";
import type { PoolView, TokenSide } from "../api";
import { type MainPoolChoice, mainPool, type PoolRule } from "./main-pool";

type PoolSides = { baseToken: { address: string }; quoteToken: { address: string } };
type PricedPool = PoolSides & { baseTokenPriceUsd: string | null; quoteTokenPriceUsd: string | null };

/**
 * The pools of `mint` among several pool lists, each pool once. A quote asset's own list is no place to price it: on
 * 13 December 2026 USDC's top pools were all look-alikes with billions of claimed liquidity, even a "Solana / USDC"
 * that is not SOL. Its real pool, SOL / USDC, is in SOL's list.
 */
export function poolsHolding<P extends PoolSides & { address: string }>(
  lists: readonly (readonly P[])[],
  mint: string,
): P[] {
  const seen = new Map<string, P>();
  for (const pool of lists.flat()) {
    if (pool.baseToken.address === mint || pool.quoteToken.address === mint) seen.set(pool.address, pool);
  }
  return [...seen.values()];
}

/** Which side of the pool the token is. Coingecko prices a pool's candles by side, so the chart asks for this one. */
export function tokenSide(pool: PoolSides, mint: string): TokenSide {
  return pool.quoteToken.address === mint && pool.baseToken.address !== mint ? "quote" : "base";
}

/** The USD price of the token in this pool. A pool of another token shows its base price. */
export function tokenPriceUsd(pool: PricedPool, mint: string): string | null {
  return tokenSide(pool, mint) === "quote" ? pool.quoteTokenPriceUsd : pool.baseTokenPriceUsd;
}

export type PoolSelection = MainPoolChoice<PoolView>;

const LINK_POOL_NOT_LISTED =
  "The pool in the link is not among the pools Coingecko lists for this token. Showing the main pool.";

/**
 * The pool to show: the one the user picked (it may come from a search and not be in the list), else the one the
 * URL named, else the main pool of the token (`mainPool`). A URL pool that is not in the list is said, not hidden.
 */
export function selectPool(
  pools: readonly PoolView[],
  mint: string,
  rule: PoolRule,
  picked?: PoolView,
  initialAddress?: string,
): PoolSelection {
  if (picked) return { pool: picked, notice: undefined };
  const named = pools.find((pool) => pool.address === initialAddress);
  if (named) return { pool: named, notice: undefined };
  const fallback = mainPool(pools, mint, rule);
  const missing = initialAddress !== undefined && pools.length > 0;
  return { pool: fallback.pool, notice: missing ? LINK_POOL_NOT_LISTED : fallback.notice };
}

/** The symbol Coingecko gives the token, from either side of any of its pools. */
export function tokenSymbol(pools: readonly PoolView[], mint: string): string | undefined {
  for (const pool of pools) {
    for (const token of [pool.baseToken, pool.quoteToken]) {
      if (token.address === mint) return token.symbol;
    }
  }
  return undefined;
}

/** Whether the pool trades the token on either side. */
export function poolHasToken(pool: PoolSides, mint: string): boolean {
  return pool.baseToken.address === mint || pool.quoteToken.address === mint;
}

/** A pool whose current liquidity is below the limit. Unknown liquidity is not thin: the table says "n/a". */
export function isThinPool(pool: Pick<PoolView, "reserveInUsd">, thinLiquidityUsd: string): boolean {
  return pool.reserveInUsd !== null && parseDecimal(pool.reserveInUsd).lt(thinLiquidityUsd);
}

import type { PoolView, TokenSide } from "./api";

type PoolSides = { baseToken: { address: string }; quoteToken: { address: string } };

/** Which side of the pool the token is. Coingecko prices a pool's candles by side, so the chart asks for this one. */
export function tokenSide(pool: PoolSides, mint: string): TokenSide {
  return pool.quoteToken.address === mint && pool.baseToken.address !== mint ? "quote" : "base";
}

/** The USD price of the token in this pool. A pool of another token shows its base price. */
export function tokenPriceUsd(pool: PoolView, mint: string): string | null {
  return tokenSide(pool, mint) === "quote" ? pool.quoteTokenPriceUsd : pool.baseTokenPriceUsd;
}

export type PoolSelection = { pool: PoolView | undefined; notice: string | undefined };

const LINK_POOL_NOT_LISTED =
  "The pool in the link is not among the pools Coingecko lists for this token. Showing the first pool.";

/**
 * The pool to show: the one the user picked (it may come from a search and not be in the list), else the one the
 * URL named, else the first (Coingecko's own order). A URL pool that is not in the list is said, not hidden.
 */
export function selectPool(pools: readonly PoolView[], picked?: PoolView, initialAddress?: string): PoolSelection {
  if (picked) return { pool: picked, notice: undefined };
  const named = pools.find((pool) => pool.address === initialAddress);
  if (named) return { pool: named, notice: undefined };
  const missing = initialAddress !== undefined && pools.length > 0;
  return { pool: pools[0], notice: missing ? LINK_POOL_NOT_LISTED : undefined };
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

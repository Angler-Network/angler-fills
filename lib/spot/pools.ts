import type { PoolView } from "./api";

/** The pool to show: the one the user picked, else the one the URL named, else the first (Coingecko's own order). */
export function selectPool(pools: readonly PoolView[], chosen?: string, initial?: string): PoolView | undefined {
  return pools.find((pool) => pool.address === chosen) ?? pools.find((pool) => pool.address === initial) ?? pools[0];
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

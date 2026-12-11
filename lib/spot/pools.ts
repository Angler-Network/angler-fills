import { parseDecimal } from "@/lib/money";
import type { PoolView, TokenSide } from "./api";

type PoolSides = { baseToken: { address: string }; quoteToken: { address: string } };
type PricedPool = PoolSides & { baseTokenPriceUsd: string | null; quoteTokenPriceUsd: string | null };

/** Which side of the pool the token is. Coingecko prices a pool's candles by side, so the chart asks for this one. */
export function tokenSide(pool: PoolSides, mint: string): TokenSide {
  return pool.quoteToken.address === mint && pool.baseToken.address !== mint ? "quote" : "base";
}

/** The USD price of the token in this pool. A pool of another token shows its base price. */
export function tokenPriceUsd(pool: PricedPool, mint: string): string | null {
  return tokenSide(pool, mint) === "quote" ? pool.quoteTokenPriceUsd : pool.baseTokenPriceUsd;
}

type ListedSides = {
  baseToken: { address: string; coingeckoCoinId?: string | undefined };
  quoteToken: { address: string; coingeckoCoinId?: string | undefined };
};

export type DefaultPool<P> = { pool: P | undefined; notice: string | undefined };

const NO_LISTED_COUNTERPART =
  "Coingecko links no pool of this token to a listed coin on the other side, so the first pool is shown.";

/**
 * The pool to show and to backtest when nobody picked one: the first in Coingecko's order whose other token is linked to
 * a listed coin (`coingecko_coin_id`). The first pool alone can be a look-alike token's (the first pool of the SOL mint is
 * a MONERO / SOL pool with a 1.7 billion USD reserve and 36 candles). With no such pool the first one is used, and the
 * notice says so.
 */
export function defaultPool<P extends ListedSides>(pools: readonly P[], mint: string): DefaultPool<P> {
  const [listed] = listedPools(pools, mint);
  if (listed !== undefined) return { pool: listed, notice: undefined };
  return { pool: pools[0], notice: pools.length > 0 ? NO_LISTED_COUNTERPART : undefined };
}

function listedPools<P extends ListedSides>(pools: readonly P[], mint: string): P[] {
  return pools.filter((pool) => {
    const other = pool.baseToken.address === mint ? pool.quoteToken : pool.baseToken;
    return other.coingeckoCoinId !== undefined;
  });
}

/**
 * The pool a backtest runs on: among the pools whose other token is a listed coin, the one with the most trades in the
 * last 24 hours, not the deepest. A deep pool that trades once in two minutes leaves most headlines with no price near
 * them; a pool that trades every few seconds prices them all. The first of equal ones wins (Coingecko's order, by
 * liquidity). With no trade count, or no listed pool, it is `defaultPool`.
 */
export function mostActivePool<P extends ListedSides & { transactionsH24: number | null }>(
  pools: readonly P[],
  mint: string,
): DefaultPool<P> {
  const listed = listedPools(pools, mint);
  const busiest = listed.reduce<P | undefined>(
    (best, pool) => ((pool.transactionsH24 ?? -1) > (best?.transactionsH24 ?? -1) ? pool : best),
    undefined,
  );
  return busiest === undefined || busiest.transactionsH24 === null
    ? defaultPool(pools, mint)
    : { pool: busiest, notice: undefined };
}

export type PoolSelection = DefaultPool<PoolView>;

const LINK_POOL_NOT_LISTED =
  "The pool in the link is not among the pools Coingecko lists for this token. Showing the first pool.";

/**
 * The pool to show: the one the user picked (it may come from a search and not be in the list), else the one the
 * URL named, else `defaultPool`. A URL pool that is not in the list is said, not hidden.
 */
export function selectPool(
  pools: readonly PoolView[],
  mint: string,
  picked?: PoolView,
  initialAddress?: string,
): PoolSelection {
  if (picked) return { pool: picked, notice: undefined };
  const named = pools.find((pool) => pool.address === initialAddress);
  if (named) return { pool: named, notice: undefined };
  const fallback = defaultPool(pools, mint);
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

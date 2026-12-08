import type { PoolView } from "./api";
import { tokenPriceUsd } from "./pools";

export type SearchToken = {
  address: string;
  symbol: string;
  name: string;
  /** USD price in the pool with the most liquidity. */
  priceUsd: string | null;
  /** Reserve of that pool. */
  liquidityUsd: string | null;
  pools: number;
};

function matches(token: { symbol: string; name: string }, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return token.symbol.toLowerCase().includes(needle) || token.name.toLowerCase().includes(needle);
}

/** The side of the pool the search is about: the one that is no quote asset; with two or none, the one that matches the text, else the base. */
function searched(pool: PoolView, query: string, quoteAssets: ReadonlySet<string>): PoolView["baseToken"] {
  const baseIsQuote = quoteAssets.has(pool.baseToken.address);
  const quoteIsQuote = quoteAssets.has(pool.quoteToken.address);
  if (baseIsQuote !== quoteIsQuote) return baseIsQuote ? pool.quoteToken : pool.baseToken;
  if (!matches(pool.baseToken, query) && matches(pool.quoteToken, query)) return pool.quoteToken;
  return pool.baseToken;
}

const liquidityOf = (pool: PoolView): number => Number(pool.reserveInUsd ?? 0);

/**
 * The tokens behind a pool search: one entry per token, not per pool ("Bonk / SOL" on three venues is one Bonk). The most
 * liquid pool of a token gives its price. Most liquid token first. The ordering uses a float: it is a sort key, never a figure.
 */
export function searchTokens(
  pools: readonly PoolView[],
  query: string,
  quoteAssets: ReadonlySet<string>,
): SearchToken[] {
  const best = new Map<string, { token: PoolView["baseToken"]; pool: PoolView; pools: number }>();
  for (const pool of pools) {
    const token = searched(pool, query, quoteAssets);
    const found = best.get(token.address);
    if (found === undefined) best.set(token.address, { token, pool, pools: 1 });
    else
      best.set(token.address, {
        ...found,
        pool: liquidityOf(pool) > liquidityOf(found.pool) ? pool : found.pool,
        pools: found.pools + 1,
      });
  }
  return [...best.values()]
    .map(({ token, pool, pools: count }) => ({
      address: token.address,
      symbol: token.symbol,
      name: token.name,
      priceUsd: tokenPriceUsd(pool, token.address),
      liquidityUsd: pool.reserveInUsd,
      pools: count,
    }))
    .sort((a, b) => Number(b.liquidityUsd ?? 0) - Number(a.liquidityUsd ?? 0));
}

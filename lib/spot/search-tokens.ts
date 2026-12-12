import type Decimal from "decimal.js";
import { Money, parseDecimal, toDecimalString } from "@/lib/money";
import type { PoolView } from "./api";
import { tokenPriceUsd } from "./pools";

export type SearchToken = {
  address: string;
  symbol: string;
  name: string;
  /** USD price in the pool with the most liquidity. */
  priceUsd: string | null;
  /** The reserves of the token's pools in the answer, added: one figure for the token, not the figure of one pool. Null when no pool has a reserve. */
  liquidityUsd: string | null;
  /** The most liquid pool of the token: the one that opens when the token is picked. */
  pool: PoolView;
  /** Coingecko links the token to a listed coin. A look-alike with an inflated reserve is not. */
  listed: boolean;
  /** The pools of the answer that hold the token. */
  pools: number;
  /** The token's logo, or none. */
  imageUrl: string | undefined;
};

function matches(token: { symbol: string; name: string }, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return token.symbol.toLowerCase().includes(needle) || token.name.toLowerCase().includes(needle);
}

/**
 * The side of the pool the search is about. The side that is no quote asset, unless the text names the quote side and not
 * the other ("usdc" finds USDC, not every token paired with it). With two quote assets or none, the side that matches the
 * text, else the base.
 */
function searched(pool: PoolView, query: string, quoteAssets: ReadonlySet<string>): PoolView["baseToken"] {
  const { baseToken: base, quoteToken: quote } = pool;
  const baseIsQuote = quoteAssets.has(base.address);
  const quoteIsQuote = quoteAssets.has(quote.address);
  if (baseIsQuote !== quoteIsQuote) {
    const [named, other] = baseIsQuote ? [base, quote] : [quote, base];
    return matches(named, query) && !matches(other, query) ? named : other;
  }
  if (!matches(base, query) && matches(quote, query)) return quote;
  return base;
}

const liquidityOf = (pool: PoolView): number => Number(pool.reserveInUsd ?? 0);

type Found = { token: PoolView["baseToken"]; pool: PoolView; pools: number; reserves: PoolView["reserveInUsd"][] };

function totalLiquidity(reserves: readonly (string | null)[]): string | null {
  const known = reserves.filter((reserve): reserve is string => reserve !== null);
  if (known.length === 0) return null;
  return toDecimalString(known.reduce<Decimal>((sum, reserve) => sum.plus(parseDecimal(reserve)), new Money(0)));
}

/**
 * The tokens behind a pool search: one entry per token, not per pool ("Bonk / SOL" on three venues is one Bonk). The most
 * liquid pool of a token gives its price, and its liquidity is the reserves of all its pools in the answer added. Listed
 * tokens first (a fake with an inflated reserve cannot lead), then the most liquid. The ordering uses a float: it is a sort key, never a figure.
 */
export function searchTokens(
  pools: readonly PoolView[],
  query: string,
  quoteAssets: ReadonlySet<string>,
): SearchToken[] {
  const best = new Map<string, Found>();
  for (const pool of pools) {
    const token = searched(pool, query, quoteAssets);
    const found = best.get(token.address);
    if (found === undefined) best.set(token.address, { token, pool, pools: 1, reserves: [pool.reserveInUsd] });
    else
      best.set(token.address, {
        ...found,
        pool: liquidityOf(pool) > liquidityOf(found.pool) ? pool : found.pool,
        pools: found.pools + 1,
        reserves: [...found.reserves, pool.reserveInUsd],
      });
  }
  return [...best.values()]
    .map(({ token, pool, pools: count, reserves }) => ({
      address: token.address,
      symbol: token.symbol,
      name: token.name,
      priceUsd: tokenPriceUsd(pool, token.address),
      liquidityUsd: totalLiquidity(reserves),
      pool,
      listed: token.coingeckoCoinId !== undefined,
      pools: count,
      imageUrl: token.imageUrl,
    }))
    .sort((a, b) => Number(b.listed) - Number(a.listed) || Number(b.liquidityUsd ?? 0) - Number(a.liquidityUsd ?? 0));
}

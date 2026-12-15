import type Decimal from "decimal.js";
import { Money, parseDecimal, toDecimalString } from "@/lib/shared/money";
import type { PoolView } from "./api";
import { liquidityNotCredible, mainPool, type PoolRule } from "./pools/main-pool";
import { tokenPriceUsd } from "./pools/pools";

export type SearchToken = {
  address: string;
  symbol: string;
  name: string;
  /** USD price in the main pool. */
  priceUsd: string | null;
  /** The reserves of the token's pools in the answer, added: one figure for the token, not the figure of one pool. A pool whose liquidity is not credible counts for nothing. Null when no pool has one. */
  liquidityUsd: string | null;
  /** The main pool of the token: the one that opens when the token is picked. */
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

type Found = { token: PoolView["baseToken"]; pools: PoolView[] };

/** The reserves of the pools whose figure is credible, added. A pool that lists more liquidity than it trades has none that counts. */
function totalLiquidity(pools: readonly PoolView[], maxLiquidityToVolume: string): string | null {
  const known = pools.flatMap((pool) =>
    pool.reserveInUsd === null || liquidityNotCredible(pool, maxLiquidityToVolume) ? [] : [pool.reserveInUsd],
  );
  if (known.length === 0) return null;
  return toDecimalString(known.reduce<Decimal>((sum, reserve) => sum.plus(parseDecimal(reserve)), new Money(0)));
}

/**
 * The tokens behind a pool search: one entry per token, not per pool ("Bonk / SOL" on three venues is one Bonk). The main
 * pool of a token among its pools in the answer (the page's one rule, `mainPool`) gives its price and is the pool that
 * opens when the token is picked; its liquidity is the credible reserves of all its pools in the answer added. Listed tokens first
 * (a fake with an inflated reserve cannot lead), then the most liquid. The ordering uses a float: it is a sort key, never a figure.
 */
export function searchTokens(
  pools: readonly PoolView[],
  query: string,
  quoteAssets: ReadonlySet<string>,
  rule: PoolRule,
): SearchToken[] {
  const found = new Map<string, Found>();
  for (const pool of pools) {
    const token = searched(pool, query, quoteAssets);
    found.set(token.address, { token, pools: [...(found.get(token.address)?.pools ?? []), pool] });
  }
  return [...found.values()]
    .flatMap(({ token, pools: group }) => {
      const { pool } = mainPool(group, token.address, rule);
      if (pool === undefined) return [];
      return [
        {
          address: token.address,
          symbol: token.symbol,
          name: token.name,
          priceUsd: tokenPriceUsd(pool, token.address),
          liquidityUsd: totalLiquidity(group, rule.maxLiquidityToVolume),
          pool,
          listed: token.coingeckoCoinId !== undefined,
          pools: group.length,
          imageUrl: token.imageUrl,
        },
      ];
    })
    .sort((a, b) => Number(b.listed) - Number(a.listed) || Number(b.liquidityUsd ?? 0) - Number(a.liquidityUsd ?? 0));
}

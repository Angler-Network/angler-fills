import type { Article } from "@/lib/headline/schema/api";
import type { PoolView } from "@/lib/spot/api";
import { mainPool, type PoolRule } from "@/lib/spot/pools/main-pool";

/** The latest headline of a token the landing lists: its article, and the site that published it. */
export type LatestHeadline = Pick<Article, "title" | "url" | "importanceScore" | "ingestedAt"> & {
  /** The host name of the article's link, such as `coindesk.com`. Null without a link. */
  site: string | null;
};

/** One offered token in the landing's table, as the spot screen and the chips show it. */
export type MarketRow = {
  address: string;
  symbol: string;
  imageUrl: string | undefined;
  /** USD, in the token's main pool. Null when the pool has no price for it. */
  priceUsd: string | null;
  /** Percent over 24 hours ("1.5" is 1.5%). Null when the token is the quote side of its pool, or none is given. */
  change24hPercent: string | null;
  liquidityUsd: string | null;
  /** Headlines in the backtest window, as the chip counts them. Null when the count is not kept. */
  headlines: number | null;
  latest: LatestHeadline | null;
  /** A tokenized stock: its news is the company's. */
  stock: boolean;
};

export type MarketToken = { address: string; stock: boolean; headlines: number | null; latest: LatestHeadline | null };

/**
 * The token's figures from its main pool, the pool the spot screen opens: the side of the pool that is the token, since
 * its main pool may list it second. The 24 hour change Coingecko gives is the base token's only.
 */
export function marketRowOf(token: MarketToken, pools: readonly PoolView[], rule: PoolRule): MarketRow | null {
  const pool = mainPool(pools, token.address, rule).pool;
  if (pool === undefined) return null;
  const base = pool.baseToken.address === token.address;
  const side = base ? pool.baseToken : pool.quoteToken;
  return {
    ...token,
    symbol: side.symbol,
    imageUrl: side.imageUrl,
    priceUsd: base ? pool.baseTokenPriceUsd : pool.quoteTokenPriceUsd,
    change24hPercent: base ? (pool.priceChangeH24Percent ?? null) : null,
    liquidityUsd: pool.reserveInUsd,
  };
}

function siteOf(url: string | null): string | null {
  if (url === null) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** The article Angler read last, of a backtest's articles. Null with none. */
export function latestHeadline(articles: Readonly<Record<string, Article>>): LatestHeadline | null {
  const [newest] = Object.values(articles).sort((a, b) => Date.parse(b.ingestedAt) - Date.parse(a.ingestedAt));
  if (newest === undefined) return null;
  const { title, url, importanceScore, ingestedAt } = newest;
  return { title, url, importanceScore, ingestedAt, site: siteOf(url) };
}

import { parseDecimal, parsePositiveDecimal } from "@/lib/money";

type Side = { address: string; coingeckoCoinId?: string | undefined };

/** What the rule reads of a pool. The pool of the server and the pool view of the page both fit it. */
export type RankablePool = {
  baseToken: Side;
  quoteToken: Side;
  reserveInUsd: string | null;
  volumeH24Usd: string | null;
  /** Buys and sells of the last 24 hours. */
  transactionsH24?: number | null | undefined;
};

export type MainPoolChoice<P> = { pool: P | undefined; notice: string | undefined };

const NO_LISTED_COUNTERPART =
  "Coingecko links no pool of this token to a listed coin on the other side, so the most active pool is shown.";

/**
 * A pool that lists more liquidity than `maxRatio` times its 24 hour volume. A pool with $1.6 billion and $7 million of
 * daily volume is a look-alike's or a stale figure, and no trade is measured against it. A pool with no liquidity or no
 * volume figure cannot be judged and is not flagged.
 */
export function liquidityNotCredible(
  pool: Pick<RankablePool, "reserveInUsd" | "volumeH24Usd">,
  maxRatio: string,
): boolean {
  if (pool.reserveInUsd === null || pool.volumeH24Usd === null) return false;
  return parseDecimal(pool.reserveInUsd).gt(parsePositiveDecimal(maxRatio).times(parseDecimal(pool.volumeH24Usd)));
}

/** The token is the quote side of the pool and not its base: its price in the pool is the inverse of what the pool lists. */
export function isQuoteSide(pool: Pick<RankablePool, "baseToken" | "quoteToken">, mint: string): boolean {
  return pool.quoteToken.address === mint && pool.baseToken.address !== mint;
}

function counterpartListed(pool: RankablePool, mint: string): boolean {
  const other = pool.baseToken.address === mint ? pool.quoteToken : pool.baseToken;
  return other.coingeckoCoinId !== undefined;
}

type Rank = [quoteSide: number, notCredible: number, unlisted: number, trades: number];

/** Lower sorts first. Trades count backwards, and a pool with no count is after every pool that has one. */
function rankOf(pool: RankablePool, mint: string, maxRatio: string): Rank {
  return [
    Number(isQuoteSide(pool, mint)),
    Number(liquidityNotCredible(pool, maxRatio)),
    Number(!counterpartListed(pool, mint)),
    -(pool.transactionsH24 ?? -1),
  ];
}

function compareRanks(a: Rank, b: Rank): number {
  for (const [index, value] of a.entries()) {
    const difference = value - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * The pools of a token in the order the page lists them, the first being its main pool. One rule, used by the chart, the
 * swap card, the cost check, the headline backtest and the search row, so the page never names two main pools:
 *  1. pools where the token is the base side, before those where it is the quote side (a launchpad pool "X / Bonk" is
 *     a pool of X);
 *  2. pools whose liquidity is credible (at most `maxRatio` times the 24 hour volume), before those that are not;
 *  3. pools with a listed coin on the other side, before a look-alike's;
 *  4. the pool with the most trades in the last 24 hours (a deep pool that trades once in two minutes leaves a headline
 *     with no price near it), then Coingecko's order, which is by liquidity and volume.
 */
export function rankPools<P extends RankablePool>(pools: readonly P[], mint: string, maxRatio: string): P[] {
  return pools
    .map((pool, index) => ({ pool, index, rank: rankOf(pool, mint, maxRatio) }))
    .sort((a, b) => compareRanks(a.rank, b.rank) || a.index - b.index)
    .map(({ pool }) => pool);
}

/**
 * The pool a trade's cost is estimated on: the one with the most `reserve_in_usd` among the pools where the token is the
 * base side, the liquidity is credible and the other side is a listed coin. Not the main pool: that one is ranked by
 * trades, for its candles, and the busiest pool can be a small one. A router reaches the deepest pool at least, so its
 * reserve does not overstate the impact of a swap the way a small busy pool does. Undefined when no pool qualifies.
 */
export function deepestPool<P extends RankablePool>(
  pools: readonly P[],
  mint: string,
  maxRatio: string,
): P | undefined {
  let deepest: P | undefined;
  for (const pool of pools) {
    if (pool.baseToken.address !== mint || pool.reserveInUsd === null) continue;
    if (liquidityNotCredible(pool, maxRatio) || !counterpartListed(pool, mint)) continue;
    if (!parseDecimal(pool.reserveInUsd).gt(0)) continue;
    if (deepest === undefined || parseDecimal(pool.reserveInUsd).gt(parseDecimal(deepest.reserveInUsd ?? "0"))) {
      deepest = pool;
    }
  }
  return deepest;
}

/** The main pool of a token: the first of `rankPools`, with a notice when no pool of the token has a listed coin on the other side. */
export function mainPool<P extends RankablePool>(
  pools: readonly P[],
  mint: string,
  maxRatio: string,
): MainPoolChoice<P> {
  const [pool] = rankPools(pools, mint, maxRatio);
  if (pool === undefined) return { pool: undefined, notice: undefined };
  return { pool, notice: counterpartListed(pool, mint) ? undefined : NO_LISTED_COUNTERPART };
}

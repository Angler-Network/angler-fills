import { Money, parseDecimal, parsePositiveDecimal } from "@/lib/shared/money";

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

/**
 * How a token's pools are ranked. `activeTradeShare`: a pool is active when its 24 hour trades are at least this share of
 * the busiest pool's. `quoteAssets`: the token is itself a quote asset (USDC, SOL); it may be either side of its main
 * pool, and a pool against another quote asset (SOL / USDC) comes first, so a deep pool of an unknown token cannot set
 * the price of USDC.
 */
export type PoolRule = { maxLiquidityToVolume: string; activeTradeShare: string; quoteAssets?: readonly string[] };

type Tier = [notAgainstQuoteAsset: number, quoteSide: number, notCredible: number, unlisted: number];

function againstQuoteAsset(pool: RankablePool, mint: string, quoteAssets: readonly string[]): boolean {
  const other = pool.baseToken.address === mint ? pool.quoteToken.address : pool.baseToken.address;
  return other !== mint && quoteAssets.includes(other);
}

function tierOf(pool: RankablePool, mint: string, rule: PoolRule): Tier {
  const { quoteAssets } = rule;
  return [
    quoteAssets === undefined ? 0 : Number(!againstQuoteAsset(pool, mint, quoteAssets)),
    quoteAssets === undefined ? Number(isQuoteSide(pool, mint)) : 0,
    Number(liquidityNotCredible(pool, rule.maxLiquidityToVolume)),
    Number(!counterpartListed(pool, mint)),
  ];
}

function compareNumbers(a: readonly number[], b: readonly number[]): number {
  for (const [index, value] of a.entries()) {
    const difference = value - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

const reserveOf = (pool: RankablePool) =>
  pool.reserveInUsd === null ? new Money(-1) : parseDecimal(pool.reserveInUsd);

/**
 * The pools of a token in the order the page lists them, the first being its main pool. One rule, used by the chart, the
 * swap card, the cost check, the headline backtest and the search row, so the page never names two main pools:
 *  0. for a quote asset (`rule.quoteAssets`), pools against another quote asset first;
 *  1. pools where the token is the base side, before those where it is the quote side (a launchpad pool "X / Bonk" is
 *     a pool of X), except for a quote asset;
 *  2. pools whose liquidity is credible (at most `maxLiquidityToVolume` times the 24 hour volume), before those that are not;
 *  3. pools with a listed coin on the other side, before a look-alike's;
 *  4. active pools before quiet ones: a pool trades at least `activeTradeShare` of the busiest first-tier pool's trades
 *     (a deep pool that trades once in two minutes leaves a headline with no price near it);
 *  5. the most liquidity, so a small busy pool does not set the price of a token that trades deep elsewhere; then
 *     Coingecko's order.
 */
export function rankPools<P extends RankablePool>(pools: readonly P[], mint: string, rule: PoolRule): P[] {
  const tiered = pools.map((pool, index) => ({ pool, index, tier: tierOf(pool, mint, rule) }));
  const best = tiered.reduce<Tier | null>(
    (lowest, { tier }) => (lowest === null || compareNumbers(tier, lowest) < 0 ? tier : lowest),
    null,
  );
  const busiest = Math.max(
    0,
    ...tiered
      .filter(({ tier }) => best !== null && compareNumbers(tier, best) === 0)
      .map(({ pool }) => pool.transactionsH24 ?? 0),
  );
  const floor = parseDecimal(rule.activeTradeShare).times(busiest);
  const quiet = (pool: RankablePool) => Number(new Money(pool.transactionsH24 ?? 0).lt(floor));
  return tiered
    .sort(
      (a, b) =>
        compareNumbers(a.tier, b.tier) ||
        quiet(a.pool) - quiet(b.pool) ||
        reserveOf(b.pool).comparedTo(reserveOf(a.pool)) ||
        a.index - b.index,
    )
    .map(({ pool }) => pool);
}

/**
 * The pool a trade's cost is estimated on: the one with the most `reserve_in_usd` among the pools where the token is the
 * base side, the liquidity is credible and the other side is a listed coin, active or not. The main pool must also be
 * active, for its candles, so it can be a smaller pool. A router reaches the deepest pool at least, so its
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
export function mainPool<P extends RankablePool>(pools: readonly P[], mint: string, rule: PoolRule): MainPoolChoice<P> {
  const [pool] = rankPools(pools, mint, rule);
  if (pool === undefined) return { pool: undefined, notice: undefined };
  return { pool, notice: counterpartListed(pool, mint) ? undefined : NO_LISTED_COUNTERPART };
}

/**
 * The order of the pools table: the main pool first, then every other pool by liquidity, deepest first, so a deep pool
 * with few trades today is not listed under shallow busy ones. A pool with no liquidity figure comes last.
 */
export function tableOrder<P extends RankablePool>(ranked: readonly P[]): P[] {
  const [main, ...rest] = ranked;
  if (main === undefined) return [];
  const depth = (pool: P) => (pool.reserveInUsd === null ? new Money(-1) : parseDecimal(pool.reserveInUsd));
  return [main, ...[...rest].sort((a, b) => depth(b).comparedTo(depth(a)))];
}

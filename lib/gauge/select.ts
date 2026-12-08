import type { NewsItem } from "@/lib/angler/news";
import type { Pool, PoolToken } from "@/lib/coingecko/pool";
import { parseDecimal } from "@/lib/money";
import { SECONDS_PER_MINUTE } from "@/lib/report/market-price";
import { MS_PER_SECOND } from "@/lib/time";
import type { GaugeParams } from "./types";

export function seconds(time: string): number {
  return Date.parse(time) / MS_PER_SECOND;
}

/** Two importance scores are alike when they are within `band` points. The limit passes. */
export function inImportanceBand(importance: number, reference: number, band: number): boolean {
  return Math.abs(importance - reference) <= band;
}

/** Two liquidities are alike when each is at most `band` times the other. The limit passes. A liquidity at or below 0 is not. */
export function inLiquidityBand(liquidity: string, reference: string, band: string): boolean {
  const own = parseDecimal(reference);
  const other = parseDecimal(liquidity);
  const ratio = parseDecimal(band);
  return other.gt(0) && own.gt(0) && other.gte(own.div(ratio)) && other.lte(own.times(ratio));
}

export type Candidate = { token: PoolToken; poolAddress: string; liquidityUsd: string };

/**
 * The tokens to read next to the card's token, from pools Coingecko lists (the trending and the top pools, in the order
 * given): the base token of a pool, once, when Coingecko links it to a listed coin, it is not a quote asset, and the
 * pool's liquidity is in the band. A token is read through the first pool of the lists that names it as base.
 */
export function pickCandidates(
  pools: readonly Pool[],
  own: { address: string; liquidityUsd: string },
  quoteAssets: readonly string[],
  params: Pick<GaugeParams, "liquidityBand">,
  limit: number,
): Candidate[] {
  const picked = new Map<string, Candidate>();
  for (const pool of pools) {
    const token = pool.baseToken;
    if (picked.size >= limit) break;
    if (token.address === own.address || picked.has(token.address)) continue;
    if (token.coingeckoCoinId === undefined || quoteAssets.includes(token.address)) continue;
    if (pool.reserveInUsd === null || !inLiquidityBand(pool.reserveInUsd, own.liquidityUsd, params.liquidityBand))
      continue;
    picked.set(token.address, { token, poolAddress: pool.address, liquidityUsd: pool.reserveInUsd });
  }
  return [...picked.values()];
}

function newer(a: NewsItem, b: NewsItem): number {
  return Date.parse(b.ingestedAt) - Date.parse(a.ingestedAt) || b.id - a.id;
}

/**
 * The newest item the app could have known by `now`: not `late`, ingested at or before `now`, the latest `ingestedAt`
 * and on a tie the larger id. `items` are already the token's own (`newsForToken`). Null with none.
 */
export function newestNews(items: readonly NewsItem[], now: Date): NewsItem | null {
  const known = items.filter((item) => !item.late && Date.parse(item.ingestedAt) <= now.getTime());
  return known.sort(newer)[0] ?? null;
}

/**
 * The past items of one token that can enter the sample, newest first and at most `limit`: not the newest item itself,
 * not `late`, known at `now` (ingested at or before it: a gauge as of a past time must not see what came after), importance
 * in the band, and old enough that the horizon has run out (`publishedAt` + horizon is not after `now`).
 */
export function pastItems(
  items: readonly NewsItem[],
  newest: NewsItem,
  now: Date,
  params: Pick<GaugeParams, "importanceBand" | "horizonMinutes">,
  limit: number,
): NewsItem[] {
  const horizonEnd = now.getTime() / MS_PER_SECOND - params.horizonMinutes * SECONDS_PER_MINUTE;
  return items
    .filter(
      (item) =>
        item.id !== newest.id &&
        !item.late &&
        Date.parse(item.ingestedAt) <= now.getTime() &&
        inImportanceBand(item.importanceScore, newest.importanceScore, params.importanceBand) &&
        seconds(item.publishedAt) <= horizonEnd,
    )
    .sort(newer)
    .slice(0, limit);
}

/**
 * The items one computation reads candles for, at most `cap` in all. One item of each token in turn, so a busy token
 * does not use up the cap before the others are read. Within a token the newest come first.
 */
export function withinCandleBudget<T>(groups: readonly (readonly T[])[], cap: number): T[] {
  const chosen: T[] = [];
  const depth = Math.max(0, ...groups.map((group) => group.length));
  for (let rank = 0; rank < depth && chosen.length < cap; rank += 1) {
    for (const group of groups) {
      const item = group[rank];
      if (item !== undefined && chosen.length < cap) chosen.push(item);
    }
  }
  return chosen;
}

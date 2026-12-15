import type { PricePoint } from "@/lib/shared/market/candle";
import { headlineFields } from "@/lib/angler/news/article";
import type { NewsItem } from "@/lib/angler/news/news";
import { isPastNewsAge } from "@/lib/angler/news/news-age";
import { newsForToken, type TokenRef } from "@/lib/angler/news/token-match";
import type { Pool, PoolToken } from "@/lib/coingecko/endpoints/pool";
import { parseDecimal, toDecimalString } from "../../shared/money";
import type { LatencyArticle, LatencyEntry, LatencyToken, UnreadReason } from "../schema/latency-schema";
import type { SwapCost } from "../../shared/market/swap-cost";
import { tokenOf } from "./totals";
import type { Swap } from "../types";
import { MS_PER_SECOND } from "@/lib/shared/time";

/**
 * The item a trader could have acted on: not `late`, and ingested strictly before the swap (an item ingested in the
 * swap's own second was not known before it). The newest by `ingestedAt` wins; a tie goes to the larger id, so the
 * result does not depend on the order of `items`. `published_at` never decides.
 */
export function newestNewsBefore(items: readonly NewsItem[], swapTimestamp: number): NewsItem | null {
  let best: { item: NewsItem; ingestedMs: number } | null = null;
  for (const item of items) {
    const ingestedMs = Date.parse(item.ingestedAt);
    if (item.late || !(ingestedMs < swapTimestamp * MS_PER_SECOND)) continue;
    if (best === null || ingestedMs > best.ingestedMs || (ingestedMs === best.ingestedMs && item.id > best.item.id)) {
      best = { item, ingestedMs };
    }
  }
  return best?.item ?? null;
}

/** The news of one token (the symbol-and-name guard of `newsForToken` applied), then the newest item before the swap. */
export function newsBeforeSwap(items: readonly NewsItem[], token: TokenRef, swapTimestamp: number): NewsItem | null {
  return newestNewsBefore(newsForToken([...items], token), swapTimestamp);
}

/** Seconds from the ingest of the news to the swap. Exact: `ingestedAt` has milliseconds. */
export function delaySeconds(ingestedAt: string, swapTimestamp: number): string {
  const ms = parseDecimal(String(swapTimestamp * MS_PER_SECOND - Date.parse(ingestedAt)));
  return toDecimalString(ms.div(MS_PER_SECOND));
}

/** Whether an article is recent enough for the swap to count it: the news age rule, from the ingest to the swap. */
export function withinNewsAge(item: NewsItem, swapTimestamp: number, maxMinutes: number): boolean {
  return !isPastNewsAge(swapTimestamp * MS_PER_SECOND - Date.parse(item.ingestedAt), maxMinutes);
}

/** Angler's own lag: from the publisher's time to the time Angler read the item, in seconds. */
function ingestLagSeconds(item: NewsItem): string {
  return toDecimalString(
    parseDecimal(String(Date.parse(item.ingestedAt) - Date.parse(item.publishedAt))).div(MS_PER_SECOND),
  );
}

export type DelaySide = "buy" | "sell";

export type DelayCost = { fillPriceUsd: string; delayCostUsd: string; delayCostShare: string };

/**
 * What waiting from the publication to the fill cost, per the swap's own amounts.
 *   fill_usd = value / amount            value = value_in (a buy) or value_out (a sell), the quote side at its market price
 *   buy:     delay_cost = (fill_usd - publication) x amount = value - publication x amount
 *   sell:    delay_cost = (publication - fill_usd) x amount = publication x amount - value
 *   share    = delay_cost / (publication x amount) = the same difference of prices over the publication price
 * The fill price is in USD per token. The report's `fillPrice` is sold per bought token, which is USD only when the sold side
 * is a dollar stablecoin, so it is not used here.
 */
export function computeDelayCost(input: {
  side: DelaySide;
  /** Traded token amount of the swap, above zero. */
  amount: string;
  /** USD value of the swap's money side at the market price. */
  value: string;
  /** Token price at publication in USD, above zero. */
  publicationPrice: string;
}): DelayCost {
  const amount = parseDecimal(input.amount);
  const value = parseDecimal(input.value);
  const atPublication = parseDecimal(input.publicationPrice).times(amount);
  const cost = input.side === "buy" ? value.minus(atPublication) : atPublication.minus(value);
  return {
    fillPriceUsd: toDecimalString(value.div(amount)),
    delayCostUsd: toDecimalString(cost),
    delayCostShare: toDecimalString(cost.div(atPublication)),
  };
}

export type TradedToken = { side: DelaySide; address: string; coin: PoolToken | undefined };

/**
 * The token a swap is counted under (`tokenOf`, so the by-token totals and this section agree), with the pool's own
 * record of it. Null when both sides are quote assets: that swap trades no token.
 */
export function tradedToken(swap: Swap, pool: Pool | null, quoteAssets: ReadonlySet<string>): TradedToken | null {
  if (quoteAssets.has(swap.sold.address) && quoteAssets.has(swap.bought.address)) return null;
  const address = tokenOf(swap, quoteAssets);
  const coin = [pool?.baseToken, pool?.quoteToken].find((token) => token?.address === address);
  return { side: address === swap.bought.address ? "buy" : "sell", address, coin };
}

export type ListedToken = TradedToken & { coin: PoolToken };

/** A token Coingecko links to a listed coin (`coingecko_coin_id`). Only then is its news looked up: a look-alike has none. */
export function isListed(traded: TradedToken): traded is ListedToken {
  return traded.coin?.coingeckoCoinId !== undefined;
}

export type NewsLookup = {
  item: NewsItem | null;
  /** The oldest time the news pages of the coin cover. */
  coveredFrom: string;
  truncated: boolean;
};

export type EntryInput = {
  row: SwapCost;
  /** Null: both sides of the swap are quote assets. */
  traded: TradedToken | null;
  /** Null when the token has no listed coin, so no news was read, or when the news of its coin could not be read (`newsNotRead`). */
  news: NewsLookup | null;
  /** Why the news of the token's coin was not read. Only for a listed token. */
  newsNotRead?: UnreadReason | undefined;
  /** The candle at publication of `news.item`. Null when none opens within the gap, "read_failed" when the read failed. */
  publication: PricePoint | "read_failed" | null;
  /** `GAUGE_HORIZON_MINUTES`: an article this old or older at the swap is not about the swap. */
  maxAgeMinutes: number;
};

function articleOf(item: NewsItem, symbol: string): LatencyArticle {
  return {
    id: item.id,
    ...headlineFields(item, symbol),
    url: item.url ?? null,
    importanceScore: item.importanceScore,
    publishedAt: item.publishedAt,
    ingestedAt: item.ingestedAt,
    ingestLagSeconds: ingestLagSeconds(item),
  };
}

function tokenOfEntry(traded: TradedToken): LatencyToken {
  const { side, address, coin } = traded;
  return { side, address, symbol: coin?.symbol ?? address, name: coin?.name ?? address };
}

/** One swap of the report, as a row of the latency section. Every swap gets one: none is dropped. */
export function latencyEntry({ row, traded, news, newsNotRead, publication, maxAgeMinutes }: EntryInput): LatencyEntry {
  const { swap } = row;
  const ref = {
    txSignature: swap.txSignature,
    poolAddress: swap.poolAddress,
    dex: swap.dex,
    timestamp: swap.timestamp,
  };
  if (row.status !== "priced") return { status: "swap_not_priced", swap: ref };
  if (traded === null) return { status: "quote_swap", swap: ref };
  const token = tokenOfEntry(traded);
  if (newsNotRead !== undefined) return { status: "news_not_read", swap: ref, token, reason: newsNotRead };
  if (news === null) return { status: "no_listed_coin", swap: ref, token };
  if (news.item === null) {
    const uncovered = news.truncated && swap.timestamp * MS_PER_SECOND < Date.parse(news.coveredFrom);
    return uncovered
      ? { status: "news_not_covered", swap: ref, token, coveredFrom: news.coveredFrom }
      : { status: "no_news", swap: ref, token };
  }
  const articleFields = {
    news: articleOf(news.item, token.symbol),
    delaySeconds: delaySeconds(news.item.ingestedAt, swap.timestamp),
  };
  if (!withinNewsAge(news.item, swap.timestamp, maxAgeMinutes)) {
    return { status: "no_recent_news", swap: ref, token, ...articleFields };
  }
  if (publication === "read_failed") {
    return { status: "no_publication_price", reason: "read_failed", swap: ref, token, ...articleFields };
  }
  if (publication === null) {
    return { status: "no_publication_price", reason: "no_candle", swap: ref, token, ...articleFields };
  }
  // A candle that opens after the swap would price the fill against a later price.
  if (publication.candleTime > swap.timestamp) {
    return { status: "no_publication_price", reason: "after_swap", swap: ref, token, ...articleFields };
  }
  const bought = traded.side === "buy";
  const amount = bought ? swap.bought.amount : swap.sold.amount;
  const cost = computeDelayCost({
    side: traded.side,
    amount,
    value: bought ? row.valueIn : row.valueOut,
    publicationPrice: publication.price,
  });
  return {
    status: "matched",
    swap: ref,
    token,
    ...articleFields,
    publication: { price: publication.price, candleTimestamp: publication.candleTime },
    amount,
    ...cost,
  };
}

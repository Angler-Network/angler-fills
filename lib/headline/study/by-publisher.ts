import { BPS_SCALE, parseDecimal } from "@/lib/shared/money";
import { isPricedTrade } from "@/lib/headline/engine/priced-trade";
import type { TradeResult } from "@/lib/headline/types";
import type { ByPublisher, PublisherGroup } from "./publisher-schema";
import { spreadOf } from "./stats";

/** The host of a link, lowercase and without a leading `www.`. Null with no link or one that does not parse. */
export function publisherDomain(url: string | null | undefined): string | null {
  if (url === null || url === undefined || !URL.canParse(url)) return null;
  return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
}

function byCountThenName(a: PublisherGroup, b: PublisherGroup): number {
  if (a.out !== b.out) return b.out - a.out;
  if (a.domain === b.domain) return 0;
  if (a.domain === null) return 1;
  if (b.domain === null) return -1;
  return a.domain < b.domain ? -1 : 1;
}

/**
 * The trades with an entry and an exit price, whatever their status, grouped by the domain of their article's link. For
 * each domain: the median gross move (bps, the rule's direction) of the headlines of every other domain. Reads the
 * trades only; it changes none of them.
 */
export function leaveOnePublisherOut(
  trades: readonly TradeResult[],
  articles: Readonly<Record<string, { url: string | null }>>,
): ByPublisher {
  const priced = trades.filter(isPricedTrade).map((trade) => ({
    newsId: trade.newsId,
    bps: parseDecimal(trade.grossReturn).times(BPS_SCALE),
    domain: publisherDomain(articles[trade.newsId]?.url),
  }));
  const groups = new Map<string | null, string[]>();
  for (const { newsId, domain } of priced) groups.set(domain, [...(groups.get(domain) ?? []), newsId]);
  const baseline = spreadOf(priced.map((headline) => headline.bps));
  const domains = [...groups].map(([domain, newsIds]): PublisherGroup => {
    const rest = priced.filter((headline) => headline.domain !== domain);
    return {
      domain,
      out: newsIds.length,
      left: rest.length,
      medianLeftBps: spreadOf(rest.map((headline) => headline.bps)).median,
      newsIds,
    };
  });
  return { baseline: { n: baseline.n, medianBps: baseline.median }, domains: domains.sort(byCountThenName) };
}

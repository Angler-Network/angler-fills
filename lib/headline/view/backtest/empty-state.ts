import { formatRate } from "@/lib/shared/format";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import { newsSubject } from "./news-subject";

/**
 * Why a backtest has little or nothing to show, one sentence each. Empty means the table and the totals speak for
 * themselves. The first reason that applies leads: with no candles or no news, the later ones follow from it.
 */
export function emptyNotices(response: BacktestResponse): string[] {
  const { news, candles, result } = response;
  const { totals } = result;
  const notices: string[] = [];
  if (news.unavailable !== null) notices.push(news.unavailable);
  else if (news.matched === 0) {
    notices.push(noMatchedNews(response));
  } else if (news.beforeCandles === news.matched && candles.count > 0) {
    notices.push(
      `All ${news.matched} news items were ingested before the candles start, so there is nothing to trade on.`,
    );
  } else if (result.trades.length === 0 && totals.newsItems > 0) {
    notices.push(belowMinimum(response));
  }
  if (candles.count === 0 && candles.windows.planned > 0) {
    notices.push("Coingecko returned no minute candles for this pool, so no trade has a price.");
  }
  // When the edge check blocked the trades, the totals say so with the numbers: a second line would repeat it.
  else if (result.trades.length > 0 && totals.taken === 0 && totals.blockedNoEdge === 0) {
    notices.push(noTradeTaken(response));
  }
  return notices;
}

function noMatchedNews({ news, token, suggestion, result }: BacktestResponse): string {
  const subject = newsSubject(token);
  if (news.keywordExcluded > 0) {
    return `Angler has ${plural(news.keywordExcluded, "headline")} linked to ${subject.about} in the window, and none holds "${result.rule.keyword}" in its headline.`;
  }
  if (news.fetched === 0) {
    const none = `Angler has no news about ${subject.about} at importance ${news.askedMinImportance} or more in the window.`;
    return suggestion === null ? none : `${none} The highest among its newest items is ${suggestion.minImportance}.`;
  }
  if (news.named === 0) {
    return token.stock
      ? `Angler returned ${news.fetched} items for ${subject.asked}, and none is tagged with the equity ${token.stock.ticker}: they mention the word, not the company, so they are left out.`
      : `Angler returned ${news.fetched} items for ${subject.asked}, and none names ${token.coinName ?? "the coin"}: they are about another coin with the same ticker, so they are left out.`;
  }
  return `Angler returned ${news.fetched} items for ${subject.asked}, and ${news.named} ${subject.named}, but Angler scored its ${token.stock ? "company" : "coin"} below ${news.minCoinConfidence} in all of them: they are namesakes or passing mentions, so they are left out.`;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** Items exist inside the candle span and none reaches the minimum: say the highest seen and what minimum gives trades. */
function belowMinimum({ news, suggestion, result }: BacktestResponse): string {
  const { newsItems } = result.totals;
  const reach = `None of the ${plural(newsItems, "item")} inside the candle span reaches importance ${result.rule.minImportance}.`;
  if (news.highestImportance === null) return reach;
  const highest = `The highest is ${news.highestImportance}.`;
  if (suggestion === null || suggestion.trades === null) return `${reach} ${highest}`;
  return `${reach} ${highest} A minimum of ${suggestion.minImportance} gives ${plural(suggestion.trades, "trade")}.`;
}

/** Items matched and none was taken: when every one is blocked by the cost limit, say the cost and the limit. */
function noTradeTaken({ result }: BacktestResponse): string {
  const { trades, totals } = result;
  const priced = trades.find((trade) => trade.status === "blocked_by_cost");
  if (priced !== undefined && "estimate" in priced && totals.blockedByCost === trades.length) {
    const { estimatedCostBps, limitBps } = priced.estimate;
    return `Every matching item is blocked by the cost limit: the estimated cost is ${formatRate(estimatedCostBps)} and the limit is ${formatRate(limitBps)}.`;
  }
  return "No trade was taken: every matching item was skipped, had no price or was blocked by the cost limit.";
}

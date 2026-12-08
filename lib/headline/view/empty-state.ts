import type { BacktestResponse } from "@/lib/headline/api";

/**
 * Why a backtest has little or nothing to show, one sentence each. Empty means the table and the totals speak for
 * themselves. The first reason that applies leads: with no candles or no news, the later ones follow from it.
 */
export function emptyNotices(response: BacktestResponse): string[] {
  const { news, candles, result } = response;
  const { totals, rule } = result;
  const notices: string[] = [];
  if (news.unavailable !== null) notices.push(news.unavailable);
  else if (news.matched === 0) {
    notices.push(
      news.fetched === 0
        ? `Angler has no news about ${response.token.symbol} in the window.`
        : `Angler returned ${news.fetched} items for the ticker ${response.token.symbol}, and none names ${response.token.coinName ?? "the coin"}: they are about another coin with the same ticker, so they are left out.`,
    );
  } else if (news.beforeCandles === news.matched && candles.count > 0) {
    notices.push(
      `All ${news.matched} news items were ingested before the candles start, so there is nothing to trade on.`,
    );
  } else if (result.trades.length === 0) {
    notices.push(`None of the ${totals.newsItems} news items has an importance of ${rule.minImportance} or more.`);
  }
  if (candles.count === 0) notices.push("Coingecko has no minute candles for this pool, so no trade has a price.");
  else if (result.trades.length > 0 && totals.taken === 0) {
    notices.push("No trade was taken: every matching item was skipped, had no price or was blocked by the cost limit.");
  }
  return notices;
}

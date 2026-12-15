import type { BacktestResponse } from "@/lib/headline/schema/api";
import type { ArmNews } from "./api";

/**
 * The headlines of a backtest result that a replay can use, newest ingest first: those that gave a trade of the rule. A
 * trade is never late (a late item is skipped), so the replay's `late` is false. Replaying one runs the matcher, a real
 * quote and the guard on it, as if Angler had just read it.
 */
export function replayHeadlines(response: Pick<BacktestResponse, "result" | "articles">): ArmNews[] {
  return response.result.trades
    .filter((trade) => trade.status !== "skipped_late" && trade.status !== "skipped_overlap")
    .flatMap((trade) => {
      const article = response.articles[trade.newsId];
      return article === undefined ? [] : [{ ...article, id: Number(trade.newsId), late: false }];
    })
    .sort((a, b) => Date.parse(b.ingestedAt) - Date.parse(a.ingestedAt) || b.id - a.id);
}

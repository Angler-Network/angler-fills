import type { BacktestResponse } from "@/lib/headline/schema/api";
import { replayHeadlines } from "@/lib/headline/arm/replay-items";
import { isPricedTrade } from "@/lib/headline/engine/priced-trade";
import type { Side, TradeResult } from "@/lib/headline/types";
import { linkRuleText } from "../backtest/news/news-counts";

type Picked = Pick<BacktestResponse, "result" | "articles">;

/** The trade of one headline of the backtest, by news id. */
export function tradeOf(response: Pick<BacktestResponse, "result">, newsId: string): TradeResult | undefined {
  return response.result.trades.find((trade) => trade.newsId === newsId);
}

/**
 * The headline the step-by-step replay runs: the newest one the replay can use (`replayHeadlines`) whose trade has an
 * entry and an exit candle, so every step has its figures. Null when no headline of the backtest has both.
 */
export function newestPricedNews(response: Picked): string | null {
  const priced = new Set(response.result.trades.filter(isPricedTrade).map((trade) => trade.newsId));
  const item = replayHeadlines(response).find((news) => priced.has(String(news.id)));
  return item === undefined ? null : String(item.id);
}

export type StepReplay =
  /** The backtest is still being read. */
  | { kind: "wait" }
  /** No replay runs, and why. */
  | { kind: "blocked"; text: string }
  /** Replay this headline. */
  | { kind: "ready"; newsId: string };

export const SELL_NOT_REPLAYED =
  "A sell rule is not replayed: arming it would sell from your wallet. Set the side to buy.";
export const BACKTEST_FAILED = "The backtest could not be read, so there is no headline to replay.";
export const NOTHING_PRICED =
  "No headline of this backtest has both an entry and an exit candle, so there is none to replay. Lower the minimum importance and run it again.";

/** What the step-by-step replay does with the page's backtest: wait for it, replay its newest priced headline, or say why not. */
export function stepReplay(
  backtest: { status: "idle" | "loading" } | { status: "error" } | { status: "ready"; data: Picked },
  side: Side | null,
): StepReplay {
  if (side === "sell") return { kind: "blocked", text: SELL_NOT_REPLAYED };
  if (backtest.status === "error") return { kind: "blocked", text: BACKTEST_FAILED };
  if (backtest.status !== "ready") return { kind: "wait" };
  const newsId = newestPricedNews(backtest.data);
  return newsId === null ? { kind: "blocked", text: NOTHING_PRICED } : { kind: "ready", newsId };
}

/** Why the headline counts for the token: the coins Angler tagged it with, and the link rule the backtest applied to it. */
export function coinMatchText(
  response: Pick<BacktestResponse, "news" | "token">,
  coins: readonly string[] | undefined,
): string {
  const tags =
    coins === undefined || coins.length === 0
      ? "Angler sent no coin tags with this headline."
      : `Angler tagged this headline ${coins.join(", ")}.`;
  return `${tags} ${linkRuleText(response.news, response.token)} This headline is one of the ${response.news.matched} linked items.`;
}

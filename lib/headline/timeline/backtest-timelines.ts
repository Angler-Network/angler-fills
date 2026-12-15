import type { MinuteCandle } from "@/lib/shared/market/candle";
import { parseDecimal } from "@/lib/shared/money";
import { spreadOf } from "@/lib/headline/study/stats";
import { isPricedTrade } from "@/lib/headline/engine/priced-trade";
import type { Side, TradeResult } from "@/lib/headline/types";
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/shared/time";
import type { TimelineSummary } from "./schema";
import { buildTimeline, type TimelineStep, type TimelineStepKey } from "./timeline";

type ArticleTimes = { publishedAt: string; ingestedAt: string };

type Input = {
  trades: readonly TradeResult[];
  articles: Readonly<Record<string, ArticleTimes>>;
  candles: readonly MinuteCandle[];
  side: Side;
  maxGapMinutes: number;
};

/**
 * The timeline of every priced trade of a backtest: the publisher's time, the time Angler received the item, and the
 * entry (the end of the entry candle, whose close is the entry price). All three are in the data; nothing is estimated.
 */
export function backtestTimelines({
  trades,
  articles,
  candles,
  side,
  maxGapMinutes,
}: Input): Record<string, TimelineStep[]> {
  const timelines: Record<string, TimelineStep[]> = {};
  for (const trade of trades) {
    const article = articles[trade.newsId];
    if (!isPricedTrade(trade) || article === undefined) continue;
    const entryMs = (trade.entry.candleTime + SECONDS_PER_MINUTE) * MS_PER_SECOND;
    timelines[trade.newsId] = buildTimeline(
      [
        { key: "published", atMs: Date.parse(article.publishedAt) },
        { key: "received", atMs: Date.parse(article.ingestedAt) },
        { key: "entry", atMs: entryMs },
      ],
      candles,
      side,
      maxGapMinutes,
    );
  }
  return timelines;
}

function medianOf(timelines: readonly TimelineStep[][], pick: (steps: TimelineStep[]) => string | null) {
  const values = timelines.flatMap((steps) => {
    const value = pick(steps);
    return value === null ? [] : [parseDecimal(value)];
  });
  const { n, median } = spreadOf(values);
  return { n, median };
}

const step = (steps: TimelineStep[], key: TimelineStepKey) => steps.find((item) => item.key === key);

/** Medians over the trades, each with the trades it rests on: a trade with a missing figure is left out of that one only. */
export function timelineSummary(timelines: Readonly<Record<string, TimelineStep[]>>): TimelineSummary {
  const all = Object.values(timelines);
  return {
    publishedToReceived: medianOf(all, (steps) => step(steps, "received")?.secondsFromPrevious ?? null),
    receivedToEntry: medianOf(all, (steps) => step(steps, "entry")?.secondsFromPrevious ?? null),
    moveAtReceived: medianOf(all, (steps) => step(steps, "received")?.moveBps ?? null),
    moveAtEntry: medianOf(all, (steps) => step(steps, "entry")?.moveBps ?? null),
  };
}

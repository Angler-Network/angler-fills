import { parseDecimal, parsePositiveDecimal, toDecimalString } from "@/lib/money";
import { SECONDS_PER_MINUTE } from "@/lib/report/market-price";
import type { MinuteCandle } from "@/lib/report/types";
import { estimateTradeCost, isAboveLimit } from "./cost";
import { firstCandleOpeningAtOrAfter, usableCandles } from "./entry-exit";
import { summarize } from "./totals";
import type { BacktestInput, BacktestResult, NewsInput, TradeCost, TradeResult } from "./types";

type OpenTrade = { newsId: string; until: number };

type Context = Pick<BacktestInput, "rule" | "maxGapMinutes"> & { candles: readonly MinuteCandle[]; cost: TradeCost };

/**
 * Replays the rule over the news of one token. A news item enters at the first minute candle that opens at or after
 * its `ingestedAt` and leaves at the first candle that opens at or after entry + the holding time. Each item
 * gets one entry in `trades`; only items under the minimum importance are counted and not listed.
 *
 * An item decides in this order: late, overlap with a taken trade that is still open, no price at entry or exit,
 * cost above the limit, taken. Only a taken trade is open, so an item that was blocked or had no price does not
 * keep the next item out.
 */
export function runBacktest(input: BacktestInput): BacktestResult {
  const { rule, pool, news, maxGapMinutes } = input;
  const context: Context = {
    rule,
    maxGapMinutes,
    candles: usableCandles(input.candles),
    cost: estimateTradeCost(rule, pool, input.cost),
  };
  const matching = [...news]
    .sort((a, b) => a.ingestedAt - b.ingestedAt || a.id.localeCompare(b.id))
    .filter((item) => item.importanceScore >= rule.minImportance);

  const trades: TradeResult[] = [];
  let open: OpenTrade | null = null;
  for (const item of matching) {
    const base = { newsId: item.id, ingestedAt: item.ingestedAt, importanceScore: item.importanceScore };
    if (item.late) {
      trades.push({ status: "skipped_late", ...base });
    } else if (open !== null && item.ingestedAt < open.until) {
      trades.push({ status: "skipped_overlap", ...base, openTradeNewsId: open.newsId, openUntil: open.until });
    } else {
      const result = tradeFor(item, context);
      trades.push(result);
      if (result.status === "taken") open = { newsId: item.id, until: result.exit.candleTime };
    }
  }
  return { rule, pool, maxGapMinutes, trades, totals: summarize(news.length, news.length - matching.length, trades) };
}

function tradeFor(item: NewsInput, { rule, candles, maxGapMinutes, cost }: Context): TradeResult {
  const base = { newsId: item.id, ingestedAt: item.ingestedAt, importanceScore: item.importanceScore };
  const entry = firstCandleOpeningAtOrAfter(candles, item.ingestedAt, maxGapMinutes);
  if (entry === null) return { status: "no_price", ...base, missing: "entry", entry: null };
  const exitTime = entry.candleTime + rule.holdingMinutes * SECONDS_PER_MINUTE;
  const exit = firstCandleOpeningAtOrAfter(candles, exitTime, maxGapMinutes);
  if (exit === null) return { status: "no_price", ...base, missing: "exit", entry };

  const size = parsePositiveDecimal(rule.sizeUsd);
  const grossReturn = parseDecimal(exit.price).div(parseDecimal(entry.price)).minus(1);
  const grossUsd = size.times(grossReturn);
  const netUsd = grossUsd.minus(parseDecimal(cost.totalUsd));
  return {
    status: isAboveLimit(cost) ? "blocked_by_cost" : "taken",
    ...base,
    entry,
    exit,
    grossReturn: toDecimalString(grossReturn),
    grossUsd: toDecimalString(grossUsd),
    cost,
    netUsd: toDecimalString(netUsd),
    netReturn: toDecimalString(netUsd.div(size)),
  };
}

import { parseDecimal, parsePositiveDecimal, toDecimalString } from "@/lib/money";
import { estimateTradeCost, isAboveLimit, realisedCost } from "./cost";
import { type CloseCandle, firstCloseOpeningAtOrAfter, usableCloses } from "./entry-exit";
import { distinctNews } from "./news";
import { summarize } from "./totals";
import { validateInput } from "./validate";
import type { BacktestInput, BacktestResult, CostEstimate, NewsInput, Rule, TradeResult } from "./types";
import { SECONDS_PER_MINUTE } from "@/lib/time";

type OpenTrade = { newsId: string; until: number };

type Context = { rule: Rule; maxGapMinutes: number; candles: readonly CloseCandle[]; estimate: CostEstimate };

/**
 * Replays the rule over the news of one token. A news item enters at the close of the first minute candle that opens at
 * or after its `ingestedAt` and leaves at the close of the first candle that opens at or after the entry candle + the
 * holding time. Both are prices that traded after the news was known. Each matching item
 * gets one entry in `trades`; items under the minimum importance and repeated ids are counted and not listed.
 *
 * An item decides in this order: late, overlap with a taken trade that is still open, no price at entry or exit,
 * cost above the limit, taken. Only a taken trade is open, so an item that was blocked or had no price does not
 * keep the next item out. Throws `HeadlineInputError` when the rule, the pool, the cost parameters or the gap are invalid.
 */
export function runBacktest(input: BacktestInput): BacktestResult {
  const { pool, maxGapMinutes } = input;
  const rule = validateInput(input.rule, pool, input.cost, maxGapMinutes);
  const context: Context = {
    rule,
    maxGapMinutes,
    candles: usableCloses(input.candles),
    estimate: estimateTradeCost(rule, pool, input.cost),
  };
  const distinct = distinctNews(input.news);
  const matching = distinct.filter((item) => item.importanceScore >= rule.minImportance);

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
  const counts = {
    newsItems: distinct.length,
    duplicateNews: input.news.length - distinct.length,
    belowImportance: distinct.length - matching.length,
  };
  return { rule, pool, maxGapMinutes, trades, totals: summarize(counts, trades) };
}

function tradeFor(item: NewsInput, { rule, candles, maxGapMinutes, estimate }: Context): TradeResult {
  const base = { newsId: item.id, ingestedAt: item.ingestedAt, importanceScore: item.importanceScore };
  const entry = firstCloseOpeningAtOrAfter(candles, item.ingestedAt, maxGapMinutes);
  if (entry === null) return { status: "no_price", ...base, missing: "entry", entry: null };
  const exitTime = entry.candleTime + rule.holdingMinutes * SECONDS_PER_MINUTE;
  const exit = firstCloseOpeningAtOrAfter(candles, exitTime, maxGapMinutes);
  if (exit === null) return { status: "no_price", ...base, missing: "exit", entry };

  const size = parsePositiveDecimal(rule.sizeUsd);
  const priceMove = parseDecimal(exit.price).div(parseDecimal(entry.price)).minus(1);
  // A sell gives the token up at the entry and takes the same amount back at the exit: what the exit swaps is worth size x (1 + move) either way.
  const grossReturn = rule.side === "buy" ? priceMove : priceMove.neg();
  const grossUsd = size.times(grossReturn);
  const realised = realisedCost(estimate, size.times(priceMove.plus(1)));
  const netUsd = grossUsd.minus(parseDecimal(realised.totalUsd));
  return {
    status: isAboveLimit(estimate) ? "blocked_by_cost" : "taken",
    ...base,
    entry,
    exit,
    grossReturn: toDecimalString(grossReturn),
    grossUsd: toDecimalString(grossUsd),
    estimate,
    realisedCost: realised,
    netUsd: toDecimalString(netUsd),
    netReturn: toDecimalString(netUsd.div(size)),
  };
}

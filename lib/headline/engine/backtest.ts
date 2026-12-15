import type { PricePoint } from "@/lib/shared/market/candle";
import type Decimal from "decimal.js";
import { BPS_SCALE, parseDecimal, parsePositiveDecimal, toDecimalString } from "@/lib/shared/money";
import { estimateTradeCost, isAboveLimit, realisedCost } from "./cost";
import { type EdgeCheck, edgeCheck, edgeEvidence } from "./edge";
import { type CloseCandle, firstCloseOpeningAtOrAfter, usableCloses } from "../../shared/market/entry-exit";
import { distinctNews } from "./news";
import { summarize } from "./totals";
import { validateInput } from "./validate";
import type { BacktestInput, BacktestResult, CostEstimate, NewsInput, Rule, TradeResult } from "../types";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";

type OpenTrade = { newsId: string; until: number };

type Context = { rule: Rule; maxGapMinutes: number; candles: readonly CloseCandle[]; estimate: CostEstimate };

/** The entry and the exit price of one news item, or the point that has none. */
type Prices =
  | { priced: true; entry: PricePoint; exit: PricePoint; priceMove: Decimal }
  | { priced: false; missing: "entry" | "exit"; entry: PricePoint | null };

/**
 * Replays the rule over the news of one token. A news item enters at the close of the first minute candle that opens at
 * or after its `ingestedAt` and leaves at the close of the first candle that opens at or after the entry candle + the
 * holding time. Both are prices that traded after the news was known. Each matching item
 * gets one entry in `trades`; items under the minimum importance and repeated ids are counted and not listed.
 *
 * An item decides in this order: late, overlap with a taken trade that is still open, no price at entry or exit,
 * cost above the limit, no edge, taken. Only a taken trade is open, so an item that was blocked or had no price does not
 * keep the next item out. The edge is the median move of every headline that has both prices, whether or not an open
 * trade kept it out of the list, held against the round-trip cost: over the whole window, so it is the rule's verdict
 * and not a figure known at the time of one headline. Throws `HeadlineInputError` when the rule, the pool, the cost parameters or the gap are invalid.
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
  const priced = matching.map((item) => ({ item, found: pricesOf(item, context) }));
  const edge = edgeOf(
    priced.filter(({ item }) => !item.late).map(({ found }) => found),
    context,
    input.edgeMinSample,
  );

  const trades: TradeResult[] = [];
  let open: OpenTrade | null = null;
  for (const { item, found } of priced) {
    const base = { newsId: item.id, ingestedAt: item.ingestedAt, importanceScore: item.importanceScore };
    if (item.late) {
      trades.push({ status: "skipped_late", ...base });
    } else if (open !== null && item.ingestedAt < open.until) {
      trades.push({ status: "skipped_overlap", ...base, openTradeNewsId: open.newsId, openUntil: open.until });
    } else {
      const result = tradeFor(item, found, edge, context);
      trades.push(result);
      if (result.status === "taken") open = { newsId: item.id, until: result.exit.candleTime };
    }
  }
  const counts = {
    newsItems: distinct.length,
    duplicateNews: input.news.length - distinct.length,
    belowImportance: distinct.length - matching.length,
  };
  return { rule, pool, maxGapMinutes, trades, totals: summarize(counts, trades), edge };
}

function pricesOf(item: NewsInput, { candles, maxGapMinutes, rule }: Context): Prices {
  const entry = firstCloseOpeningAtOrAfter(candles, item.ingestedAt, maxGapMinutes);
  if (entry === null) return { priced: false, missing: "entry", entry: null };
  const exitTime = entry.candleTime + rule.holdingMinutes * SECONDS_PER_MINUTE;
  const exit = firstCloseOpeningAtOrAfter(candles, exitTime, maxGapMinutes);
  if (exit === null) return { priced: false, missing: "exit", entry };
  return { priced: true, entry, exit, priceMove: priceMoveOf(entry, exit) };
}

/** exit price / entry price - 1. */
export const priceMoveOf = (entry: PricePoint, exit: PricePoint): Decimal =>
  parseDecimal(exit.price).div(parseDecimal(entry.price)).minus(1);

/** A sell gives the token up at the entry and takes the same amount back at the exit: it earns what a buy loses. */
export const directed = (rule: Pick<Rule, "side">, priceMove: Decimal): Decimal =>
  rule.side === "buy" ? priceMove : priceMove.neg();

function edgeOf(prices: readonly Prices[], { rule, estimate }: Context, minSample: number): EdgeCheck {
  const moves = prices.flatMap((found) => (found.priced ? [directed(rule, found.priceMove).times(BPS_SCALE)] : []));
  return edgeCheck(edgeEvidence(moves, minSample, rule.holdingMinutes), estimate.estimatedCostBps);
}

function tradeFor(item: NewsInput, found: Prices, edge: EdgeCheck, { rule, estimate }: Context): TradeResult {
  const base = { newsId: item.id, ingestedAt: item.ingestedAt, importanceScore: item.importanceScore };
  if (!found.priced) return { status: "no_price", ...base, missing: found.missing, entry: found.entry };
  const { entry, exit, priceMove } = found;

  const size = parsePositiveDecimal(rule.sizeUsd);
  // What the exit swaps is worth size x (1 + move), whichever the side.
  const grossReturn = directed(rule, priceMove);
  const grossUsd = size.times(grossReturn);
  const realised = realisedCost(estimate, size.times(priceMove.plus(1)));
  const netUsd = grossUsd.minus(parseDecimal(realised.totalUsd));
  return {
    status: isAboveLimit(estimate) ? "blocked_by_cost" : edge.verdict === "no_edge" ? "blocked_no_edge" : "taken",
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

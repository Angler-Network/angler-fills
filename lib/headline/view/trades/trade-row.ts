import type { PricePoint } from "@/lib/shared/market/candle";
import {
  formatPercent,
  formatRate,
  formatTokenPrice,
  formatUsd,
  formatUsdWhole,
  formatInteger,
} from "@/lib/shared/format";
import type { Article } from "@/lib/headline/schema/api";
import type { PricedTrade, TradeResult } from "@/lib/headline/types";
import { parseDecimal } from "@/lib/shared/money";
import type { ExactValue } from "@/lib/shared/market/exact-values";
import { formatUtcSecond } from "@/lib/shared/format-time";
import type { EdgeCheck } from "@/lib/headline/engine/edge";
import { isPricedTrade } from "@/lib/headline/engine/priced-trade";
import { noEdgeComparison } from "../backtest/edge-text";
import { formatDelay } from "@/lib/shared/format-time";
import { MS_PER_SECOND } from "@/lib/shared/time";

/** The name of the cost column and of its lines in the exact values: only the exit leg grows with the gross, the entry stays at the rule's size. */
export const COST_NAME = "Cost, entry at the rule size and exit at the exit size (estimate)";

/** The cost checked against the limit: both swaps at the rule's size. It is the same for every trade of a run. */
export const COST_AT_SIZE_LABEL = "Cost at the rule's size, round trip (bps)";
/** The cost the trade pays: the exit sells what the trade holds at the exit price, so it moves with the price. */
export const COST_OF_TRADE_LABEL = "Cost of this trade, round trip (est., USD, bps)";

export type Tone = "up" | "down" | "flat";

type ArticleView = {
  title: string;
  originalTitle?: string | undefined;
  language?: string | undefined;
  coins?: string[] | undefined;
  /** Only an http(s) link: the news client drops any other. */
  url: string | null;
  publishedText: string;
  importance: number;
};

type PointView = { timeText: string; priceText: string };

type MoneyView = {
  grossText: string;
  grossReturnText: string;
  grossTone: Tone;
  estimatedBpsText: string;
  limitBpsText: string;
  realisedUsdText: string;
  realisedBpsText: string;
  /** Why this trade's cost differs from the cost at the rule's size, when the two read differently. Null when they agree. */
  costNoteText: string | null;
  netText: string;
  netTone: Tone;
  /** The inputs of the estimate and of the realised cost, in one line each, with where they were read. */
  estimatedInputsText: string;
  realisedInputsText: string;
  exact: ExactValue[];
};

/** Where the inputs shared by every row were read: the pool liquidity, and the minute candle of the SOL price. */
export type RowSources = {
  /** "read 15:09:15 UTC (...)" or "recorded ...": when the pool liquidity was read. */
  liquidityRead: string;
  /** The pool the pool model prices a swap on: "JUP / SOL, Meteora". */
  costPoolName: string;
  /** When the live quote the trades pay was read, or null when there is no quote. */
  quoteRead: string | null;
  /** Text of the time of the SOL price's candle, or null when there is no SOL price. */
  solCandleText: string | null;
  /** The edge check of the whole run: it decides the rows the edge blocked. */
  edge: EdgeCheck;
};

export type TradeRowView = {
  newsId: string;
  statusLabel: string;
  /** What the status means for an item that was not priced or not traded; null for a priced trade. */
  reason: string | null;
  /** The trade is in the totals. */
  counted: boolean;
  article: ArticleView | null;
  /** The ingest time the engine used, rounded up to the second: the entry is the close of the first candle that opens at or after it. */
  ingestedText: string;
  entry: PointView | null;
  /** How long after the ingest the entry candle opens. The price is its close, so it traded after the ingest. Null with no entry candle. */
  entryWaitText: string | null;
  exit: PointView | null;
  money: MoneyView | null;
};

export function toneOf(value: string): Tone {
  const decimal = parseDecimal(value);
  return decimal.gt(0) ? "up" : decimal.lt(0) ? "down" : "flat";
}

function point(candle: PricePoint): PointView {
  return { timeText: formatUtcSecond(candle.candleTime), priceText: formatTokenPrice(candle.price) };
}

function entryWait(trade: TradeResult): string | null {
  const entry = isPricedTrade(trade) || (trade.status === "no_price" && trade.entry !== null) ? trade.entry : null;
  return entry === null ? null : formatDelay(String(Math.max(0, entry.candleTime - trade.ingestedAt)));
}

function seconds(iso: string): number {
  return Math.floor(Date.parse(iso) / MS_PER_SECOND);
}

function articleView(article: Article): ArticleView {
  return {
    title: article.title,
    originalTitle: article.originalTitle,
    language: article.language,
    coins: article.coins,
    url: article.url,
    publishedText: formatUtcSecond(seconds(article.publishedAt)),
    importance: article.importanceScore,
  };
}

const usd = formatUsd;

function exactValues(trade: PricedTrade, sources: RowSources): ExactValue[] {
  const { estimate, realisedCost } = trade;
  const { networkFee } = estimate;
  return [
    { label: "Ingest time used, unix seconds, rounded up", value: String(trade.ingestedAt) },
    { label: "Size", value: estimate.sizeUsd },
    {
      label: "Impact of each swap from",
      value:
        estimate.impactSource === "quote"
          ? "today's live Jupiter quote at the size"
          : "the pool model on the pool's reserve",
    },
    {
      label: `Liquidity of ${sources.costPoolName}, today's value, not at the time of the news`,
      value: estimate.poolLiquidityUsd,
    },
    { label: "Entry price, close of the entry candle", value: trade.entry.price },
    { label: "Exit price, close of the exit candle", value: trade.exit.price },
    { label: "Gross return", value: trade.grossReturn },
    { label: "Gross", value: trade.grossUsd },
    { label: "Network fee, lamports per swap", value: String(networkFee.lamports) },
    { label: "SOL price", value: networkFee.solPriceUsd ?? "unavailable: the network fee is left out" },
    { label: "SOL price, candle time", value: sources.solCandleText ?? "none" },
    { label: "Pool liquidity, read", value: sources.liquidityRead },
    { label: "Network fee per swap, USD", value: networkFee.usdPerLeg ?? "left out" },
    { label: "Estimate: entry impact share", value: estimate.entry.impactFraction },
    { label: "Estimate: entry impact", value: estimate.entry.impactUsd },
    { label: "Estimate: exit impact share", value: estimate.exit.impactFraction },
    { label: "Estimate: exit impact", value: estimate.exit.impactUsd },
    { label: "Estimate: total", value: estimate.totalUsd },
    { label: "Estimate: bps of the size", value: estimate.estimatedCostBps },
    { label: "Cost limit, bps", value: estimate.limitBps },
    { label: `${COST_NAME}: exit size`, value: realisedCost.exit.sizeUsd },
    { label: `${COST_NAME}: exit impact share`, value: realisedCost.exit.impactFraction },
    { label: `${COST_NAME}: exit impact`, value: realisedCost.exit.impactUsd },
    { label: `${COST_NAME}: total`, value: realisedCost.totalUsd },
    { label: `${COST_NAME}: bps of the size`, value: realisedCost.totalBps },
    { label: "Net", value: trade.netUsd },
    { label: "Net return", value: trade.netReturn },
  ];
}

function estimatedInputs(trade: PricedTrade, sources: RowSources): string {
  const { estimate } = trade;
  if (estimate.impactSource === "quote") {
    return `Backtest quote at ${usd(estimate.sizeUsd)} from Jupiter (${sources.quoteRead ?? "read now"}) · impact ${formatPercent(estimate.entry.impactFraction)} a swap, counted on the entry and the exit`;
  }
  return `Pool ${sources.costPoolName}, ${formatUsdWhole(estimate.poolLiquidityUsd)} today (${sources.liquidityRead}) · size ${usd(estimate.sizeUsd)} · impact ${formatPercent(estimate.entry.impactFraction)} in, ${formatPercent(estimate.exit.impactFraction)} out`;
}

function realisedInputs(trade: PricedTrade, sources: RowSources): string {
  const { networkFee } = trade.estimate;
  const sol =
    networkFee.solPriceUsd === null
      ? "no SOL price, fee left out"
      : `SOL ${formatTokenPrice(networkFee.solPriceUsd)}, close so far of the candle opening ${sources.solCandleText ?? "?"} (that minute may still be forming)`;
  return `Exit ${usd(trade.realisedCost.exit.sizeUsd)}, impact ${formatPercent(trade.realisedCost.exit.impactFraction)} · fee ${formatInteger(Number(networkFee.lamports))} lamports x 2 at ${sol}`;
}

/**
 * One line for a trade whose cost reads differently from the cost at the rule's size: the exit sells the size times the
 * exit price over the entry price, and its share of the pool applies to that amount.
 */
function costNote(trade: PricedTrade): string | null {
  const { estimate, realisedCost } = trade;
  const atSize = formatRate(estimate.estimatedCostBps);
  const paid = formatRate(realisedCost.totalBps);
  if (atSize === paid) return null;
  return `The exit sells ${usd(realisedCost.exit.sizeUsd)} at the exit price, not ${usd(estimate.sizeUsd)}, so this trade's cost is ${paid} of the size against ${atSize} at the rule's size.`;
}

function moneyView(trade: PricedTrade, sources: RowSources): MoneyView {
  const { estimate, realisedCost } = trade;
  return {
    grossText: usd(trade.grossUsd),
    grossReturnText: formatPercent(trade.grossReturn),
    grossTone: toneOf(trade.grossUsd),
    estimatedBpsText: formatRate(estimate.estimatedCostBps),
    limitBpsText: formatRate(estimate.limitBps),
    realisedUsdText: usd(realisedCost.totalUsd),
    realisedBpsText: formatRate(realisedCost.totalBps),
    costNoteText: costNote(trade),
    netText: usd(trade.netUsd),
    netTone: toneOf(trade.netUsd),
    estimatedInputsText: estimatedInputs(trade, sources),
    realisedInputsText: realisedInputs(trade, sources),
    exact: exactValues(trade, sources),
  };
}

const NOT_TRADED: Record<Exclude<TradeResult["status"], PricedTrade["status"]>, string> = {
  no_price: "No price",
  skipped_late: "Skipped, late",
  skipped_overlap: "Skipped, trade open",
};

function reasonOf(trade: Exclude<TradeResult, PricedTrade>): string {
  if (trade.status === "skipped_late") {
    return "Angler read this item long after it was published, so it never reached the live channels a trader could act on.";
  }
  if (trade.status === "skipped_overlap") {
    return `The trade of news ${trade.openTradeNewsId} was still open until ${formatUtcSecond(trade.openUntil)}.`;
  }
  return trade.missing === "entry"
    ? "No minute candle opens within the gap after the ingest time: there is no entry price."
    : "No minute candle opens within the gap after the holding time: there is no exit price.";
}

function pricedStatus(trade: PricedTrade, edge: EdgeCheck): Pick<TradeRowView, "statusLabel" | "reason" | "counted"> {
  const unlisted = "The figures show what the trade would have made; no total counts it.";
  switch (trade.status) {
    case "taken":
      return { statusLabel: "Taken", reason: null, counted: true };
    case "blocked_by_cost":
      return {
        statusLabel: "Blocked by cost",
        reason: `The estimated cost, ${formatRate(trade.estimate.estimatedCostBps)}, is above the limit of ${formatRate(trade.estimate.limitBps)}. ${unlisted}`,
        counted: false,
      };
    case "blocked_no_edge":
      return {
        statusLabel: "Blocked: no edge",
        reason: `${noEdgeComparison(edge)} The median is over every headline of the run, so it is the rule's verdict. ${unlisted}`,
        counted: false,
      };
  }
}

/** One row of the trade table as display text. The exact values hold every input a reader needs to redo the figures. */
export function tradeRowView(trade: TradeResult, article: Article | undefined, sources: RowSources): TradeRowView {
  const base = {
    newsId: trade.newsId,
    article: article === undefined ? null : articleView(article),
    ingestedText: formatUtcSecond(trade.ingestedAt),
    entryWaitText: entryWait(trade),
  };
  if (isPricedTrade(trade)) {
    return {
      ...base,
      ...pricedStatus(trade, sources.edge),
      entry: point(trade.entry),
      exit: point(trade.exit),
      money: moneyView(trade, sources),
    };
  }
  return {
    ...base,
    statusLabel: NOT_TRADED[trade.status],
    reason: reasonOf(trade),
    counted: false,
    entry: trade.status === "no_price" && trade.entry !== null ? point(trade.entry) : null,
    exit: null,
    money: null,
  };
}

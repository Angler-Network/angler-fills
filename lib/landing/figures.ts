import type Decimal from "decimal.js";
import type { BuiltBacktest } from "@/lib/headline/schema/api";
import type { EdgeVerdict } from "@/lib/headline/engine/edge";
import { isPricedTrade } from "@/lib/headline/engine/priced-trade";
import { formatRateParts } from "@/lib/shared/format";
import { BPS_SCALE, Money, parseDecimal, ratioToBps, toDecimalString } from "@/lib/shared/money";
import type { ExampleResult } from "@/lib/coingecko/recording/manifest";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import type { Provenance } from "@/lib/shared/provenance";
import { MS_PER_DAY } from "@/lib/shared/time";

/** What the landing page says about the backtest: the median of the priced trades, not a claim about the future. */
export type Finding = {
  symbol: string;
  /** Median gross move from the entry candle to the exit candle, in bps (signed). */
  medianMoveBps: string;
  /** Median round-trip cost of the same trades, in bps of the rule's size. */
  medianCostBps: string;
  holdingMinutes: number;
  /** The size of the trade the cost is for, in USD. */
  sizeUsd: string;
  /** Trades with an entry and an exit price: the sample of both medians. */
  n: number;
  /** What the guard's edge check says of the rule: it blocks every priced trade when there is no edge. */
  edgeVerdict: EdgeVerdict;
  /** The news the rule ran on, ISO times. */
  from: string;
  to: string;
  provenance: Provenance;
  newsProvenance: Provenance;
  /** When the Jupiter quotes the cost comes from were read, ISO; null when no quote was read (the pool model). */
  costQuotedAt: string | null;
};

/**
 * The signed move in two sizes: the percent, large, and the bps beside it, so the number stays on one line on a phone.
 * Both carry the sign (a true minus, "+" for a rise); a figure that rounds to zero has none.
 */
export function signedMoveOf(bps: string): { percent: string; basis: string } {
  const value = parseDecimal(bps);
  const { percent, basis } = formatRateParts(value);
  const signed = (text: string) => (value.gt(0) && /[1-9]/.test(text) ? `+${text}` : text);
  return { percent: signed(percent), basis: signed(basis) };
}

function median(values: readonly Decimal[]): Decimal {
  const sorted = [...values].sort((a, b) => a.comparedTo(b));
  const middle = Math.floor(sorted.length / 2);
  const high = sorted[middle] ?? new Money(0);
  const low = sorted[middle - 1] ?? high;
  return sorted.length % 2 === 1 ? high : low.plus(high).div(2);
}

/** Null when no trade has both prices: the page then says there is nothing to show instead of a number. */
export function findingOf(response: BuiltBacktest, rule: { holdingMinutes: number; sizeUsd: string }): Finding | null {
  const priced = response.result.trades.filter(isPricedTrade);
  if (priced.length === 0) return null;
  const toBps = (fraction: string) => parseDecimal(fraction).times(BPS_SCALE);
  return {
    symbol: response.token.symbol,
    medianMoveBps: toDecimalString(median(priced.map((trade) => toBps(trade.grossReturn)))),
    medianCostBps: toDecimalString(median(priced.map((trade) => parseDecimal(trade.realisedCost.totalBps)))),
    holdingMinutes: rule.holdingMinutes,
    sizeUsd: rule.sizeUsd,
    n: priced.length,
    edgeVerdict: response.result.edge.verdict,
    from: response.news.coveredFrom,
    to: response.news.to,
    provenance: response.provenance,
    newsProvenance: response.newsProvenance,
    costQuotedAt: costQuotedAt(response),
  };
}

function costQuotedAt(response: BuiltBacktest): string | null {
  const { quote } = response.quoteCheck;
  return quote.status === "read" ? quote.quoteProvenance.readAt : null;
}

/** How much of a pool a trade is: the share the swap card's thin-liquidity check uses. */
export type PoolShare = {
  sizeSol: string;
  shareBps: string;
  poolName: string;
  poolLiquidityUsd: string;
  provenance: Provenance;
};

/** Null without a SOL price or a pool liquidity. */
export function poolShareOf(args: {
  sizeSol: string;
  solPriceUsd: string | null;
  poolName: string;
  reserveInUsd: string | null;
  provenance: Provenance;
}): PoolShare | null {
  if (args.solPriceUsd === null || args.reserveInUsd === null) return null;
  const sizeUsd = parseDecimal(args.sizeSol).times(parseDecimal(args.solPriceUsd));
  return {
    sizeSol: args.sizeSol,
    shareBps: toDecimalString(ratioToBps(sizeUsd, parseDecimal(args.reserveInUsd))),
    poolName: args.poolName,
    poolLiquidityUsd: args.reserveInUsd,
    provenance: args.provenance,
  };
}

/** What one wallet paid, as the report's totals say it, and when the figures were read or recorded. */
export type Audit = {
  /** The example's label, such as "Memecoin seller". Null for a wallet with none. */
  name: string | null;
  totalCostUsd: string;
  costBps: string;
  swaps: number;
  days: number;
  /** ISO time of the newest read behind the figures. */
  readAt: string;
  /** True when the figures come from the recording of the examples, not from a report built now. */
  recorded: boolean;
};

const daysOf = (window: { from: string; to: string }) =>
  Math.round((Date.parse(`${window.to}Z`) - Date.parse(`${window.from}Z`)) / MS_PER_DAY);

export function auditOf(report: WalletReport, name: string | null = null): Audit | null {
  const { overall } = report.totals;
  if (overall.swaps === 0) return null;
  return {
    name,
    totalCostUsd: overall.totalCost,
    costBps: overall.costBps,
    swaps: overall.swaps,
    days: daysOf(report.window),
    readAt: report.dataAsOf,
    recorded: report.provenance.coingecko.mode === "demo",
  };
}

/** The same from the recorded result of an example wallet: what the report page's card shows for it. */
export function auditOfExample(result: ExampleResult): Audit | null {
  if (result.pricedSwaps === 0) return null;
  return {
    name: result.label,
    totalCostUsd: result.totalCost,
    costBps: result.costBps,
    swaps: result.pricedSwaps,
    days: daysOf(result.window),
    readAt: result.recordedAt,
    recorded: true,
  };
}

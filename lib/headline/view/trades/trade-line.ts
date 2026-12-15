import { formatRateParts, formatSignedPercent, formatTokenPrice } from "@/lib/shared/format";
import { isPricedTrade } from "@/lib/headline/engine/priced-trade";
import type { TradeResult } from "@/lib/headline/types";
import { BPS_SCALE, parseDecimal } from "@/lib/shared/money";
import { MS_PER_SECOND } from "@/lib/shared/time";

const PERCENT_SCALE = 100;

/** The figures of one trade on one line of the table. The row's details hold the rest. Null where the trade has none. */
export type TradeLineView = {
  /** "26 Jun 12:02": the minute Angler read the news, UTC. */
  readText: string;
  /** "$0.21488 to $0.21533". */
  moveText: string | null;
  /** The gross return of the rule's side, signed: "+0.21%". */
  grossText: string | null;
  /** The cost of the round trip in bps of the size: "97.1 bps". */
  costText: string | null;
};

const SHORT_TIME = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
});

/** "26 Jun 12:02", UTC, the same text on the server and in the browser. */
export function shortUtcTime(unixSeconds: number): string {
  return SHORT_TIME.format(new Date(unixSeconds * MS_PER_SECOND)).replace(",", "");
}

export function tradeLineView(trade: TradeResult): TradeLineView {
  const readText = shortUtcTime(trade.ingestedAt);
  if (!isPricedTrade(trade)) return { readText, moveText: null, grossText: null, costText: null };
  return {
    readText,
    moveText: `${formatTokenPrice(trade.entry.price)} to ${formatTokenPrice(trade.exit.price)}`,
    grossText: formatSignedPercent(parseDecimal(trade.grossReturn).times(PERCENT_SCALE)),
    costText: formatRateParts(trade.realisedCost.totalBps).basis,
  };
}

export type TradeOrder = "time" | "net";

/** Net of a priced trade, in bps of the size; a trade with no figures sorts after every priced one. */
function netOf(trade: TradeResult): number {
  return isPricedTrade(trade) ? parseDecimal(trade.netReturn).times(BPS_SCALE).toNumber() : -Infinity;
}

/** By the time Angler read the news (the engine's order), or by net, the best first. */
export function sortTrades(trades: readonly TradeResult[], order: TradeOrder): TradeResult[] {
  if (order === "time") return [...trades];
  return [...trades].sort((a, b) => netOf(b) - netOf(a) || a.ingestedAt - b.ingestedAt);
}

/**
 * The rows the table renders: every trade sorted first, then the first `maxRows` unless the reader asked for all. The
 * sort runs over every trade, so "Net" puts the best trade of the whole result first, not the best of the first rows.
 */
export function tableRows(
  trades: readonly TradeResult[],
  order: TradeOrder,
  maxRows: number,
  showAll: boolean,
): { rows: TradeResult[]; hidden: number } {
  const sorted = sortTrades(trades, order);
  const rows = showAll ? sorted : sorted.slice(0, maxRows);
  return { rows, hidden: sorted.length - rows.length };
}

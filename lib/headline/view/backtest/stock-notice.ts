import { formatCount, formatPercent } from "@/lib/shared/format";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import { Money } from "@/lib/shared/money";

export type StockNotice = {
  label: string;
  lines: string[];
};

function share(count: number, of: number): string {
  return formatPercent(new Money(count).div(of));
}

/**
 * What a reader of a tokenized stock's result must know before trusting it, from the run's own counts: the label,
 * how the news was matched, the headlines that had no price (the exchange is closed at night and on weekends, so a
 * pool may have no candle near the entry) and the trades the cost guard blocked (the pools are thin). Null for any other token.
 */
export function stockNotice({ token, result }: Pick<BacktestResponse, "token" | "result">): StockNotice | null {
  if (!token.stock) return null;
  const { ticker, company } = token.stock;
  const { trades, totals, maxGapMinutes } = result;
  const lines = [
    `News is matched through the equity tag ${ticker} of ${company}, not through a coin. Treat the result as a draft until three trades are recomputed by hand from their rows.`,
  ];
  if (trades.length > 0) {
    lines.push(
      `${totals.noPrice} of the ${formatCount(trades.length, "headline")} the rule ran on (${share(totals.noPrice, trades.length)}) had no price: the stock exchange is closed at night and on weekends, and a trade needs a pool candle within ${formatCount(maxGapMinutes, "minute")} of its entry and its exit.`,
      `${totals.blockedByCost} of them (${share(totals.blockedByCost, trades.length)}) were blocked by the cost limit: the pools of tokenized stocks are thin.`,
    );
  }
  return { label: "Experimental", lines };
}

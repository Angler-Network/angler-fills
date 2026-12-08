import type { BacktestResponse } from "@/lib/headline/api";
import { formatUtcIso, formatUtcSecond } from "@/lib/report/view/format-time";

/** What the news pages cover, and whether the window was cut. */
export function newsSpanText(news: BacktestResponse["news"]): string {
  const to = formatUtcIso(news.to);
  if (news.unavailable !== null) return news.unavailable;
  const from = formatUtcIso(news.coveredFrom);
  return news.truncated
    ? `News from ${from} to ${to}. Cut: Angler has more news in the window (${formatUtcIso(news.from)} on) than the pages read, so older headlines are missing.`
    : `News from ${from} to ${to}, the whole window.`;
}

/** What the minute candles cover, and whether the history is shorter than the news window. */
export function candleSpanText(candles: BacktestResponse["candles"], windowFrom: string): string {
  if (candles.coveredFrom === null) return "Coingecko has no minute candles for this pool.";
  const newest = candles.coveredTo === null ? "" : ` to ${formatUtcSecond(candles.coveredTo)}`;
  const span = `Minute candles from ${formatUtcSecond(candles.coveredFrom)}${newest} (${candles.count} candles).`;
  return candles.cut
    ? `${span} Cut: the news window starts at ${formatUtcIso(windowFrom)}, but the candles do not reach back that far. News before the first candle is not run.`
    : span;
}

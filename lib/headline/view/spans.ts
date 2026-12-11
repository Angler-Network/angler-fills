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

/** What the minute candles of this run cover. A limit named here is the app's, never Coingecko's. */
export function candleSpanText(candles: BacktestResponse["candles"], windowFrom: string): string {
  if (candles.coveredFrom === null) return "This run read no minute candles: Coingecko returned none for this pool.";
  const newest = candles.coveredTo === null ? "" : ` to ${formatUtcSecond(candles.coveredTo)}`;
  const span = `This run read ${candles.count} minute candles, from ${formatUtcSecond(candles.coveredFrom)}${newest}.`;
  if (!candles.cut) return span;
  return candles.stoppedBy === "page_limit"
    ? `${span} It stopped at the app's limit of candle pages per run, so news from ${formatUtcIso(windowFrom)} until the first candle is not run.`
    : `The pool's candles start at ${formatUtcSecond(candles.coveredFrom)}, after the news window starts at ${formatUtcIso(windowFrom)}; news before the first candle is not run.`;
}

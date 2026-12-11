import type { BacktestResponse } from "@/lib/headline/api";
import { formatUtcIso, formatUtcSecond } from "@/lib/report/view/format-time";
import { MS_PER_SECOND } from "@/lib/time";

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function formatUtcDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** What the news pages cover, and whether the window was cut. */
export function newsSpanText(news: BacktestResponse["news"]): string {
  const to = formatUtcIso(news.to);
  if (news.unavailable !== null) return news.unavailable;
  const from = formatUtcIso(news.coveredFrom);
  const asked = `Angler was asked for importance ${news.askedMinImportance} and above.`;
  return news.truncated
    ? `News from ${from} to ${to}. ${asked} Cut: the window starts ${formatUtcIso(news.from)}, but the ${news.pageLimit} pages of 200 items read end at ${from}, so older headlines are missing.`
    : `News from ${from} to ${to}, the whole window. ${asked}`;
}

/** What the minute candles of this run cover. A limit named here is the app's, never Coingecko's. */
export function candleSpanText(candles: BacktestResponse["candles"]): string {
  const { planned, read } = candles.windows;
  if (planned === 0) return "No headline needs a price, so this run read no minute candles.";
  if (candles.coveredFrom === null || candles.coveredTo === null) {
    return `This run read ${plural(read, "window")} of minute candles and Coingecko returned none for this pool.`;
  }
  const span = `This run read ${candles.count} minute candles in ${plural(read, "window")} around the headlines, from ${formatUtcSecond(candles.coveredFrom)} to ${formatUtcSecond(candles.coveredTo)}.`;
  return read < planned
    ? `${span} The limit of ${read} Coingecko calls per run left out ${plural(planned - read, "older window")}, so headlines before the first candle are not run.`
    : span;
}

/**
 * The one line that says what the result stands on: how many headlines at or above the rule's minimum, over which days,
 * from which data. The range starts at the first candle read when the windows of older headlines were left out, and the
 * line says how many headlines that is.
 */
export function testedLine({ news, candles, result }: BacktestResponse): string {
  const { totals } = result;
  const headlines = plural(totals.newsItems - totals.belowImportance, "headline");
  const cutAtCandles = candles.coveredFrom !== null && news.beforeCandles > 0;
  const start = cutAtCandles ? new Date((candles.coveredFrom ?? 0) * MS_PER_SECOND).toISOString() : news.coveredFrom;
  const left = cutAtCandles ? ` · ${plural(news.beforeCandles, "older headline")} not run` : "";
  return `Tested on ${headlines} from ${formatUtcDay(start)} to ${formatUtcDay(news.to)} · CoinGecko minute OHLCV, ${plural(candles.windows.read, "window")}${left}`;
}

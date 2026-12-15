import { WALLET_WINDOW_DAYS } from "@/lib/coingecko/endpoints/report-requests";
import { MS_PER_DAY, MS_PER_MINUTE } from "@/lib/shared/time";

export type HeadlineWindow = { from: Date; to: Date };

/**
 * The span the news and the candles are asked for: the same number of days as the wallet's swaps, ending at `now` cut down
 * to the minute. The end is part of every request, so a live read within one minute asks for the same URLs and the server's
 * cache answers (a read to the second would never hit it). The recorder and the route both use this function, because the
 * window names the fixtures. In demo mode `now` is the time of the recording (`recordedAt` in the manifest).
 */
export function headlineWindow(now: Date): HeadlineWindow {
  return windowOfDays(now, WALLET_WINDOW_DAYS);
}

/** The span of a backtest: `HEADLINE_NEWS_DAYS` back from `now`, cut to the minute for the same reason. */
export function backtestWindow(now: Date, days: number): HeadlineWindow {
  return windowOfDays(now, days);
}

function windowOfDays(now: Date, days: number): HeadlineWindow {
  const to = new Date(Math.floor(now.getTime() / MS_PER_MINUTE) * MS_PER_MINUTE);
  return { from: new Date(to.getTime() - days * MS_PER_DAY), to };
}

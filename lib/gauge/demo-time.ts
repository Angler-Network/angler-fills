import type { NewsItem } from "@/lib/angler/news";
import { SECONDS_PER_MINUTE } from "@/lib/report/market-price";
import { MS_PER_DAY, MS_PER_MINUTE, MS_PER_SECOND } from "@/lib/time";

export type DemoToken = { address: string; symbol: string; newest: NewsItem | null };

type DemoTimeParams = { demoAgeMinutes: number; horizonMinutes: number };

export type DemoGaugeTime = { at: Date; pickedBy: string };

/** The time the gauge of `newest` has the age `demoAgeMinutes`, and never later than the recording itself. */
function timeForAge(newest: NewsItem, recordedAt: Date, demoAgeMinutes: number): Date {
  return new Date(Math.min(Date.parse(newest.ingestedAt) + demoAgeMinutes * MS_PER_MINUTE, recordedAt.getTime()));
}

/**
 * The time the demo's gauge is computed as of, picked from the data and never by hand: the first demo token, in the
 * recorder's order, whose gauge at its newest non-late news plus `demoAgeMinutes` is `ready` (younger than the
 * horizon); when none is, the first one that has news; when none has news, the time of the recording.
 */
export function pickGaugeTime(tokens: readonly DemoToken[], recordedAt: Date, params: DemoTimeParams): DemoGaugeTime {
  const withNews = tokens.flatMap((token) =>
    token.newest === null
      ? []
      : [{ token, newest: token.newest, at: timeForAge(token.newest, recordedAt, params.demoAgeMinutes) }],
  );
  const ready = withNews.find(
    ({ newest, at }) =>
      (at.getTime() - Date.parse(newest.ingestedAt)) / MS_PER_SECOND < params.horizonMinutes * SECONDS_PER_MINUTE,
  );
  const chosen = ready ?? withNews[0];
  if (chosen === undefined) {
    return {
      at: recordedAt,
      pickedBy: "No demo token has news in the window: the gauge is computed as of the recording.",
    };
  }
  const { symbol } = chosen.token;
  return {
    at: chosen.at,
    pickedBy: `${params.demoAgeMinutes} minutes after the ingest of the newest non-late news of ${symbol}, the first demo token whose gauge is ${ready === undefined ? "not ready, so the first one with news" : "ready"}.`,
  };
}

/** The recorder refuses a gauge time that the minute candles cannot price: past items would have no candles. */
export function assertWithinCandleReach(at: Date, now: Date, reachDays: number): void {
  if (at.getTime() < now.getTime() - reachDays * MS_PER_DAY) {
    throw new Error(
      `The gauge time ${at.toISOString()} is older than the ${reachDays} days that Coingecko's minute candles reach (GAUGE_CANDLE_REACH_DAYS).`,
    );
  }
}

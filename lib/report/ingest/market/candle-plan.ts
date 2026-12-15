import { type MinuteWindow, planMinuteWindows, windowCovering } from "@/lib/coingecko/endpoints/ohlcv";

// One call reads many swaps: the windows of a series are the fewest that cover every timestamp asked of it, so a pool
// traded 40 times in a day is one candle request, not 40. The report and the fixture recorder plan with these
// functions from the same swaps, so the recorder records exactly the windows the report reads. A plan covers every swap
// it is given, also those that never read it (a swap whose fee could not be read does not change the others' windows).

type Series = string;
type CandleNeed = { series: Series; timestamp: number };

function planSeries(
  needs: Iterable<CandleNeed>,
  gapMinutes: number,
): (series: Series, timestamp: number) => MinuteWindow {
  const timestampsBySeries = new Map<Series, number[]>();
  for (const { series, timestamp } of needs) {
    const timestamps = timestampsBySeries.get(series) ?? [];
    timestamps.push(timestamp);
    timestampsBySeries.set(series, timestamps);
  }
  const windowsBySeries = new Map(
    [...timestampsBySeries].map(([series, timestamps]) => [series, planMinuteWindows(timestamps, gapMinutes)] as const),
  );
  return (series, timestamp) => windowCovering(windowsBySeries.get(series) ?? [], timestamp, gapMinutes);
}

type PoolSwap = { poolAddress: string; timestamp: number };

/** The window of the candles of a swap's own pool. Both sides of the pool share it. */
export function poolCandlePlan(swaps: readonly PoolSwap[], gapMinutes: number): (swap: PoolSwap) => MinuteWindow {
  const plan = planSeries(
    swaps.map(({ poolAddress, timestamp }) => ({ series: poolAddress, timestamp })),
    gapMinutes,
  );
  return ({ poolAddress, timestamp }) => plan(poolAddress, timestamp);
}

const SOL_SERIES = "sol";

/** The window of the SOL candles that price the network fee of a swap at `timestamp`, whichever SOL pool is read. */
export function solCandlePlan(swaps: readonly PoolSwap[], gapMinutes: number): (timestamp: number) => MinuteWindow {
  const plan = planSeries(
    swaps.map(({ timestamp }) => ({ series: SOL_SERIES, timestamp })),
    gapMinutes,
  );
  return (timestamp) => plan(SOL_SERIES, timestamp);
}

export type Publication = { poolAddress: string; tokenAddress: string; publishedAt: number };

/** The window of the candles at publication of a token in a pool, for the news published at `publishedAt` (unix seconds). */
export function publicationCandlePlan(
  publications: readonly Publication[],
  gapMinutes: number,
): (publication: Publication) => MinuteWindow {
  const seriesOf = ({ poolAddress, tokenAddress }: Publication) => `${poolAddress}|${tokenAddress}`;
  const plan = planSeries(
    publications.map((publication) => ({ series: seriesOf(publication), timestamp: publication.publishedAt })),
    gapMinutes,
  );
  return (publication) => plan(seriesOf(publication), publication.publishedAt);
}

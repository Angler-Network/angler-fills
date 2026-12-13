import type { ChartCandle } from "./chart-data";

/** The close prices as one line in a `width` × `height` box: lowest close at the bottom, highest at the top. */
type CloseLine = {
  /** SVG `points`: "x,y x,y …", oldest candle on the left. */
  points: string;
  low: number;
  high: number;
  /** Unix seconds of the first and the last candle. */
  fromTime: number;
  toTime: number;
};

const COORDINATE_PLACES = 2;
const round = (value: number) => Number(value.toFixed(COORDINATE_PLACES));

/** Null without a candle. One candle, or closes that never move, draw a flat line across the middle. */
export function closeLine(candles: readonly ChartCandle[], width: number, height: number): CloseLine | null {
  const first = candles[0];
  const last = candles.at(-1);
  if (first === undefined || last === undefined) return null;
  const closes = candles.map((candle) => candle.close);
  const low = Math.min(...closes);
  const high = Math.max(...closes);
  const y = (close: number) => (high === low ? height / 2 : height - ((close - low) / (high - low)) * height);
  const span = { fromTime: first.time, toTime: last.time, low, high };
  if (candles.length === 1) return { ...span, points: `0,${round(y(first.close))} ${width},${round(y(first.close))}` };
  const step = width / (candles.length - 1);
  const points = closes.map((close, index) => `${round(index * step)},${round(y(close))}`).join(" ");
  return { ...span, points };
}

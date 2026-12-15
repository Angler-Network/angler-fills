import type { Candle } from "@/lib/coingecko/endpoints/ohlcv";

/** Numbers for the chart engine. Only the drawing uses them; every money figure stays a decimal string. */
export type ChartCandle = { time: number; open: number; high: number; low: number; close: number; volume: number };

/** The chart needs strictly ascending, unique times. A repeated time keeps the first candle, like the report math does. */
export function toChartCandles(candles: readonly Candle[]): ChartCandle[] {
  const byTime = new Map<number, ChartCandle>();
  for (const { time, open, high, low, close, volume } of candles) {
    const candle = {
      time,
      open: Number(open),
      high: Number(high),
      low: Number(low),
      close: Number(close),
      volume: Number(volume),
    };
    const finite = [candle.open, candle.high, candle.low, candle.close, candle.volume].every(Number.isFinite);
    if (finite && !byTime.has(time)) byTime.set(time, candle);
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

const PRICE_SIGNIFICANT_DIGITS = 4;
const MIN_PRICE_PRECISION = 2;
/** `Number.toFixed`, which the chart formats prices with, accepts at most 100 places. */
const MAX_PRICE_PRECISION = 100;

/** Decimal places that show the smallest price on the chart with 4 significant digits, however small it is. */
export function pricePrecision(candles: readonly ChartCandle[]): number {
  const lows = candles.map((candle) => candle.low).filter((low) => low > 0);
  if (lows.length === 0) return MIN_PRICE_PRECISION;
  const zerosAfterPoint = Math.ceil(-Math.log10(Math.min(...lows))) - 1;
  const places = zerosAfterPoint + PRICE_SIGNIFICANT_DIGITS;
  return Math.min(MAX_PRICE_PRECISION, Math.max(MIN_PRICE_PRECISION, places));
}

import type { Candle } from "@/lib/coingecko/ohlcv";

/** Numbers for the chart library. Only the drawing uses them; every money figure stays a decimal string. */
export type ChartCandle = { time: number; open: number; high: number; low: number; close: number };

/** The chart needs strictly ascending, unique times. A repeated time keeps the first candle, like the report math does. */
export function toChartCandles(candles: readonly Candle[]): ChartCandle[] {
  const byTime = new Map<number, ChartCandle>();
  for (const { time, open, high, low, close } of candles) {
    const candle = { time, open: Number(open), high: Number(high), low: Number(low), close: Number(close) };
    const finite = [candle.open, candle.high, candle.low, candle.close].every(Number.isFinite);
    if (finite && !byTime.has(time)) byTime.set(time, candle);
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

const PRICE_SIGNIFICANT_DIGITS = 4;
const MIN_PRICE_PRECISION = 2;
const MAX_PRICE_PRECISION = 12;

/** Decimal places that show the smallest price on the chart with 4 significant digits. */
export function pricePrecision(candles: readonly ChartCandle[]): number {
  const lows = candles.map((candle) => candle.low).filter((low) => low > 0);
  if (lows.length === 0) return MIN_PRICE_PRECISION;
  const leadingZeros = Math.floor(-Math.log10(Math.min(...lows)));
  const places = leadingZeros + PRICE_SIGNIFICANT_DIGITS;
  return Math.min(MAX_PRICE_PRECISION, Math.max(MIN_PRICE_PRECISION, places));
}

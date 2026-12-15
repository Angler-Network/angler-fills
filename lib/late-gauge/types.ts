import type { OpenCandle } from "@/lib/shared/market/entry-exit";

/** The settings the gauge math reads: `config.gauge` and the report's candle gap. */
export type GaugeParams = {
  horizonMinutes: number;
  /** Decimal string. */
  minMoveBps: string;
  importanceBand: number;
  /** Decimal string, a ratio above 1. */
  liquidityBand: string;
  minSample: number;
  maxGapMinutes: number;
};

/** One past news item whose move the gauge could price. Times are unix seconds, prices plain decimal strings. */
export type SampleItem = {
  newsId: number;
  /** The mint and the symbol of the token the item is about. The mint tells two tokens with one ticker apart. */
  mint: string;
  symbol: string;
  ingestedAt: number;
  publishedAt: number;
  /** Open of the first minute candle at or after `publishedAt`. */
  p0: string;
  /** Open of the first minute candle at or after `publishedAt` plus the horizon. */
  pH: string;
  /** The candles of the item's window, as `usableCandles` leaves them: one per minute, oldest first. */
  candles: readonly OpenCandle[];
};

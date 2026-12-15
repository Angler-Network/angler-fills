import type { MinuteCandle } from "@/lib/shared/market/candle";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";
import type { TradeResult } from "../types";
import type { TradeCharts } from "./schema";

type ChartArgs = {
  trades: readonly TradeResult[];
  /** Any order. */
  candles: readonly MinuteCandle[];
  holdingMinutes: number;
  marginMinutes: number;
  /** The newest trades with an entry price get a chart. */
  maxCharts: number;
};

/**
 * The candles round each trade that has an entry price: from the margin before the ingest time to the margin after its
 * exit (or after the holding time when the exit has no price). The page draws them; the trade's own figures stay the
 * exact decimals of the row.
 */
export function tradeCharts({ trades, candles, holdingMinutes, marginMinutes, maxCharts }: ChartArgs): TradeCharts {
  const margin = marginMinutes * SECONDS_PER_MINUTE;
  const hold = holdingMinutes * SECONDS_PER_MINUTE;
  const priced = trades
    .flatMap((trade) => ("entry" in trade && trade.entry !== null ? [{ trade, entry: trade.entry }] : []))
    .sort((a, b) => b.trade.ingestedAt - a.trade.ingestedAt)
    .slice(0, maxCharts);
  const sorted = [...candles].sort((a, b) => a.timestamp - b.timestamp);
  return Object.fromEntries(
    priced.map(({ trade, entry }) => {
      const from = trade.ingestedAt - margin;
      const to = ("exit" in trade ? trade.exit.candleTime : entry.candleTime + hold) + margin;
      const rows = sorted
        .filter((candle) => candle.timestamp >= from && candle.timestamp <= to)
        .map((candle): [number, number, number, number, number] => [
          candle.timestamp,
          Number(candle.open),
          Number(candle.high),
          Number(candle.low),
          Number(candle.close),
        ]);
      return [trade.newsId, rows];
    }),
  );
}

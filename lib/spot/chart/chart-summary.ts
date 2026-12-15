import { formatSignedPercent } from "@/lib/shared/format";
import { formatUtcMinute } from "@/lib/shared/format-time";
import { MS_PER_SECOND } from "@/lib/shared/time";
import type { ChartCandle } from "./chart-data";

/** What the summary needs of the chart's own description (`chart.describe()`): times in ms, prices as numbers. */
export type ChartFacts = {
  decimals: number;
  last: { time: number; close: number; change: number | null } | null;
  view: {
    fromTime: number;
    toTime: number;
    bars: number;
    open: number;
    close: number;
    change: number | null;
    high: number | null;
    highTime: number;
    low: number | null;
    lowTime: number;
  } | null;
};

const MAX_DECIMALS = 12;
const PERCENT = 100;

/** The change from `from` to `to` in percent; null without a base to divide by. */
function percentChange(from: number | undefined, to: number): number | null {
  return from === undefined || from === 0 ? null : (to / from - 1) * PERCENT;
}

/**
 * The same facts from the candles themselves, all of them in view: what a chart that has not drawn them (it cannot,
 * or not yet) would say. Null without a candle.
 */
function candleFacts(candles: readonly ChartCandle[], decimals: number): ChartFacts | null {
  const first = candles[0];
  const last = candles.at(-1);
  if (first === undefined || last === undefined) return null;
  const high = candles.reduce((top, candle) => (candle.high > top.high ? candle : top), first);
  const low = candles.reduce((bottom, candle) => (candle.low < bottom.low ? candle : bottom), first);
  const ms = (candle: ChartCandle) => candle.time * MS_PER_SECOND;
  return {
    decimals,
    last: { time: ms(last), close: last.close, change: percentChange(candles.at(-2)?.close, last.close) },
    view: {
      fromTime: ms(first),
      toTime: ms(last),
      bars: candles.length,
      open: first.open,
      close: last.close,
      change: percentChange(first.open, last.close),
      high: high.high,
      highTime: ms(high),
      low: low.low,
      lowTime: ms(low),
    },
  };
}

/** The chart's own description when it has a bar, else the candles' own facts: "no data" only when there is no candle. */
export function summaryFacts(
  described: ChartFacts | null,
  candles: readonly ChartCandle[],
  decimals: number,
): ChartFacts | null {
  return described?.last ? described : candleFacts(candles, decimals);
}

/**
 * The chart in words, for a screen reader or a browser agent, in the page's own formats: "13 Dec 2026, 13:00 UTC", a
 * true minus. The chart library's own summary prints ISO times, so the page writes this one from the same facts.
 */
export function chartSummary(facts: ChartFacts | null, label: string): string {
  if (facts === null || facts.last === null) return `${label}: no data.`;
  const price = (value: number | null) =>
    value === null || !Number.isFinite(value) ? "unknown" : value.toFixed(Math.min(MAX_DECIMALS, facts.decimals));
  const change = (value: number | null) => (value === null ? "" : ` (${formatSignedPercent(value.toFixed(2))})`);
  const at = (ms: number) => formatUtcMinute(ms / MS_PER_SECOND);
  const { last, view } = facts;
  const sentences = [`${label}.`, `Last: ${price(last.close)}${change(last.change)} at ${at(last.time)}.`];
  if (view !== null) {
    sentences.push(
      `On screen: ${at(view.fromTime)} to ${at(view.toTime)} (${view.bars} bars), ${price(view.open)} to ` +
        `${price(view.close)}${change(view.change)}, high ${price(view.high)} at ${at(view.highTime)}, ` +
        `low ${price(view.low)} at ${at(view.lowTime)}.`,
    );
  }
  return sentences.join(" ");
}

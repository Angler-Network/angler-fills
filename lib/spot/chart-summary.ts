import { formatSignedPercent } from "@/lib/format";
import { formatUtcMinute } from "@/lib/report/view/format-time";
import { MS_PER_SECOND } from "@/lib/time";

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

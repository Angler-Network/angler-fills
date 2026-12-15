import { MINUS } from "@/lib/shared/format";
import { formatTokenPrice } from "@/lib/shared/format";
import type { TimelineSummary } from "@/lib/headline/timeline/schema";
import type { TimelineStep, TimelineStepKey } from "@/lib/headline/timeline/timeline";
import { parseDecimal } from "@/lib/shared/money";
import { formatUtcSecond } from "@/lib/shared/format-time";
import { formatDelay } from "@/lib/report/view/latency-view";
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/shared/time";
import type { Tone } from "./trade-row";

const LABELS: Record<TimelineStepKey, string> = {
  published: "Publisher",
  received: "Angler received",
  matched: "Rule matched",
  entry: "Entry price, at the entry candle's close",
  sent: "Sent",
  landed: "Landed",
};

const RULES = {
  prev_close: "close of the minute before",
  own_open: "open of its own minute",
  nearest: "nearest candle",
} as const;

export const NOT_RECORDED = "not recorded";

/** Under a minute to a tenth of a second ("6.2 s"); longer as minutes and seconds ("2 min 42 s"). */
export function formatStepSeconds(seconds: string): string {
  const value = parseDecimal(seconds);
  return value.abs().lt(SECONDS_PER_MINUTE) ? `${value.toFixed(1)} s` : formatDelay(seconds);
}

/** A move in bps with its sign: "+12.95 bps", "−6.40 bps", "0.00 bps". */
function formatMoveBps(bps: string): string {
  const value = parseDecimal(bps);
  const fixed = value.toFixed(2);
  const sign = value.gt(0) ? "+" : "";
  return `${sign}${fixed === "-0.00" ? "0.00" : fixed.replace(/^-/, MINUS)} bps`;
}

export type TimelineItem = {
  key: TimelineStepKey;
  label: string;
  timeText: string;
  /** "+2 min 42 s" since the step before. Null for the first, or with no time. */
  gapText: string | null;
  priceText: string;
  /** Which candle the price is, for the reader who redoes it. */
  priceSource: string | null;
  moveText: string;
  /** Up: the move was already in the price, against the order. */
  moveTone: Tone;
};

function clockText(iso: string): string {
  const ms = Date.parse(iso);
  const tenth = Math.floor((ms % MS_PER_SECOND) / 100);
  return formatUtcSecond(Math.floor(ms / MS_PER_SECOND)).replace(" UTC", `.${tenth} UTC`);
}

export function timelineItems(steps: readonly TimelineStep[]): TimelineItem[] {
  return steps.map((step) => ({
    key: step.key,
    label: LABELS[step.key],
    timeText: step.at === null ? NOT_RECORDED : clockText(step.at),
    gapText: step.secondsFromPrevious === null ? null : `+${formatStepSeconds(step.secondsFromPrevious)}`,
    priceText:
      step.price === null ? (step.at === null ? "–" : "no candle near it") : formatTokenPrice(step.price.price),
    priceSource:
      step.price === null ? null : `${RULES[step.price.rule]}, candle ${formatUtcSecond(step.price.candleTimestamp)}`,
    moveText:
      step.key === "published" && step.price !== null
        ? "the start"
        : step.moveBps === null
          ? "–"
          : formatMoveBps(step.moveBps),
    moveTone:
      step.moveBps === null || parseDecimal(step.moveBps).isZero()
        ? "flat"
        : parseDecimal(step.moveBps).gt(0)
          ? "down"
          : "up",
  }));
}

/** The split over a backtest's trades in two sentences, each figure with its n. Null with no trade. */
export function summaryText(summary: TimelineSummary): string | null {
  const { publishedToReceived, receivedToEntry, moveAtReceived, moveAtEntry } = summary;
  if (publishedToReceived.median === null || receivedToEntry.median === null) return null;
  const speed = `Median: Angler received the item ${formatStepSeconds(publishedToReceived.median)} after the publisher (n = ${publishedToReceived.n}), and the entry price came ${formatStepSeconds(receivedToEntry.median)} later (n = ${receivedToEntry.n}).`;
  if (moveAtReceived.median === null || moveAtEntry.median === null) return speed;
  return `${speed} Since the publisher's time the price had moved ${formatMoveBps(moveAtReceived.median)} when Angler received it (n = ${moveAtReceived.n}) and ${formatMoveBps(moveAtEntry.median)} at the entry (n = ${moveAtEntry.n}), in the rule's direction: a plus is the part of the move already in the price.`;
}

/** "Acted 6.2 s after Angler received the item; the price had moved +41.00 bps since the publisher's time." Null without both times. */
export function actedText(steps: readonly TimelineStep[]): string | null {
  const received = steps.find((step) => step.key === "received");
  const acted = [...steps]
    .reverse()
    .find((step) => ["sent", "entry", "matched"].includes(step.key) && step.at !== null);
  if (received?.at == null || acted?.at == null) return null;
  const seconds = String((Date.parse(acted.at) - Date.parse(received.at)) / MS_PER_SECOND);
  const verb = acted.key === "sent" ? "Sent" : acted.key === "entry" ? "Entered" : "Matched";
  const move =
    acted.moveBps === null ? "" : `; the price had moved ${formatMoveBps(acted.moveBps)} since the publisher's time`;
  return `${verb} ${formatStepSeconds(seconds)} after Angler received the item${move}.`;
}

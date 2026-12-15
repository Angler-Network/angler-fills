import { formatCount, formatExact } from "@/lib/shared/format";
import type { LateEntry, LateEntryRow } from "@/lib/headline/study/late-entry-schema";
import { formatUtcMinute } from "@/lib/shared/format-time";
import { signedRate } from "./study-view";
import { type Tone, toneOf } from "../trades/trade-row";

export type LateScenario = "firstClose" | "late";

export type ScenarioView = {
  key: LateScenario;
  /** The toggle's label: "First eligible close", "+5 min". */
  label: string;
  /** What the large figure is: "Median gross, entry 5 min later". */
  caption: string;
  median: string;
  tone: Tone;
};

export type LateEntryView = {
  title: string;
  question: string;
  scenarios: readonly [ScenarioView, ScenarioView];
  compared: string;
  difference: string;
  flipped: string;
  excluded: string;
  /** When Angler read the news against the first eligible close. Null with no priced headline. */
  readDelay: string | null;
  exit: string;
  label: string;
  blocked: string;
  limits: string;
};

/** As the other cards of the result: "+0.03% (3.3 bps)", "−0.23% (−23 bps)". "none" when there is no figure. */
export function signedBps(value: string | null): string {
  return value === null ? "none" : signedRate(value);
}

const toneOrFlat = (value: string | null): Tone => (value === null ? "flat" : toneOf(value));

function excludedText({ excluded, delayMinutes }: LateEntry): string {
  const noCandle = excluded.items.filter((item) => item.reason === "no_candle").length;
  const notBefore = excluded.n - noCandle;
  const reasons = [
    noCandle > 0 ? `${noCandle} with no candle exactly ${delayMinutes} min after the entry` : null,
    notBefore > 0 ? `${notBefore} whose late entry is not before the exit` : null,
  ].filter((part) => part !== null);
  if (reasons.length === 0)
    return `None left out: every headline has a candle exactly ${delayMinutes} min after the entry.`;
  return `${formatCount(excluded.n, "headline")} left out of both groups: ${reasons.join(", ")}.`;
}

function readDelayText({ readToFirstCloseSeconds: { n, median, max } }: LateEntry): string | null {
  if (median === null || max === null) return null;
  return `Angler read the news a median ${median} s before the first eligible close (longest ${max} s, ${formatCount(n, "headline")}).`;
}

/**
 * Every text of the "entry later" card. The figures are gross moves of past headlines: nothing was executed.
 * `holdingMinutes` is the rule's target hold: the exit is the close of the first candle at or after the entry candle + it.
 */
export function lateEntryView(late: LateEntry, symbol: string, holdingMinutes: number): LateEntryView {
  const { delayMinutes: minutes, compared, priced } = late;
  return {
    title: `If the entry had been ${minutes} minutes later`,
    question: `Same headlines, same exit. What if the entry had been ${minutes} minutes later?`,
    scenarios: [
      {
        key: "firstClose",
        label: "First eligible close",
        caption: "Median gross, entry at the close of the first candle that opens at or after Angler read the news",
        median: signedBps(late.medianAtReceiptBps),
        tone: toneOrFlat(late.medianAtReceiptBps),
      },
      {
        key: "late",
        label: `+${minutes} min`,
        caption: `Median gross, entry ${minutes} min later`,
        median: signedBps(late.medianLateBps),
        tone: toneOrFlat(late.medianLateBps),
      },
    ],
    compared: `${symbol}: ${compared} of ${formatCount(priced, "headline")} compared`,
    difference: `Difference of the medians: ${signedBps(late.differenceOfMediansBps)}`,
    flipped: `${late.flipped} of ${compared} changed sign`,
    excluded: excludedText(late),
    readDelay: readDelayText(late),
    exit: `Exit unchanged: the same candle in both. Target hold ${holdingMinutes} min: the exit is the close of the first candle that opens at or after the entry candle + ${holdingMinutes} min.`,
    label: "Gross · historical · 0 executed",
    blocked: `${late.blocked} of ${priced} blocked by the rule`,
    limits: `The exit stays the same, so the late entry is held ${minutes} minutes less than the entry at the first eligible close. This is not a cost per ${minutes} minutes of delay. The gap between the two medians is not the median of each headline's change.`,
  };
}

export type LateRowView = {
  newsId: string;
  entry: string;
  late: string;
  exit: string;
  grossFirstClose: string;
  grossLate: string;
};

const pointText = ({ candleTime, price }: LateEntryRow["entry"]) =>
  `${formatUtcMinute(candleTime)} · ${formatExact(price)}`;

/** One headline of the table: each candle's start and its exact close, and both gross moves. */
export function lateRowView(row: LateEntryRow): LateRowView {
  return {
    newsId: row.newsId,
    entry: pointText(row.entry),
    late: pointText(row.late),
    exit: pointText(row.exit),
    grossFirstClose: signedBps(row.grossAtReceiptBps),
    grossLate: signedBps(row.grossLateBps),
  };
}

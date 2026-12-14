import { formatCount, formatExact, formatRateParts } from "@/lib/format";
import type { LateEntry, LateEntryRow } from "@/lib/headline/study/late-entry-schema";
import { parseDecimal } from "@/lib/money";
import { formatUtcMinute } from "@/lib/report/view/format-time";
import { type Tone, toneOf } from "./trade-row";

export type LateScenario = "receipt" | "late";

export type ScenarioView = {
  key: LateScenario;
  /** The toggle's label: "At receipt", "+5 min". */
  label: string;
  /** What the large figure is: "Median gross, entry at receipt". */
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
  exit: string;
  label: string;
  blocked: string;
  limits: string;
};

/** Bps at one decimal with a sign: "+3.3 bps", "−23 bps". "none" when there is no figure. */
export function signedBps(value: string | null): string {
  if (value === null) return "none";
  const { basis } = formatRateParts(value);
  return parseDecimal(value).gt(0) && basis !== "0 bps" ? `+${basis}` : basis;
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

/** Every text of the "entry later" card. The figures are gross moves of past headlines: nothing was executed. */
export function lateEntryView(late: LateEntry, symbol: string): LateEntryView {
  const { delayMinutes: minutes, compared, priced } = late;
  return {
    title: `If the entry had been ${minutes} minutes later`,
    question: `Same headlines, same exit. What if the entry had been ${minutes} minutes later?`,
    scenarios: [
      {
        key: "receipt",
        label: "At receipt",
        caption: "Median gross, entry when Angler read the news",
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
    exit: "Exit unchanged: the same candle in both.",
    label: "Gross · historical · 0 executed",
    blocked: `${late.blocked} of ${priced} blocked by the rule`,
    limits: `The exit stays the same, so the late entry is held ${minutes} minutes less. This is not a cost per ${minutes} minutes of delay. The gap between the two medians is not the median of each headline's change.`,
  };
}

export type LateRowView = {
  newsId: string;
  entry: string;
  late: string;
  exit: string;
  grossAtReceipt: string;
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
    grossAtReceipt: signedBps(row.grossAtReceiptBps),
    grossLate: signedBps(row.grossLateBps),
  };
}

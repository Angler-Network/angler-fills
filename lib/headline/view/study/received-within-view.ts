import { formatCount } from "@/lib/shared/format";
import { parseDecimal } from "@/lib/shared/money";
import type { ReceivedWithin } from "@/lib/headline/study/received-within";
import { formatUtcSecond } from "@/lib/shared/format-time";
import { MS_PER_SECOND, SECONDS_PER_HOUR, SECONDS_PER_MINUTE } from "@/lib/shared/time";
import { signedRate } from "./study-view";

type Row = ReceivedWithin["rows"][number];

export const LIMITS_TEXT =
  "Lag = Angler's receive time minus the publisher's time. It does not show when a phone or a trader saw the news, and it does not prove a fill at the historical price.";

/** "Any", "60 s", "5 min", "1 h": a whole hour in hours, a whole number of minutes above one in minutes, else seconds. */
export function withinLabel(seconds: number | null): string {
  if (seconds === null) return "Any";
  if (seconds % SECONDS_PER_HOUR === 0) return `${seconds / SECONDS_PER_HOUR} h`;
  if (seconds > SECONDS_PER_MINUTE && seconds % SECONDS_PER_MINUTE === 0) return `${seconds / SECONDS_PER_MINUTE} min`;
  return `${seconds} s`;
}

/** "6 h 49 min 26 s" from exact seconds: whole seconds, the leading zero units left out. */
export function lagText(lagSeconds: string): string {
  const whole = parseDecimal(lagSeconds).floor().toNumber();
  const hours = Math.floor(whole / SECONDS_PER_HOUR);
  const minutes = Math.floor((whole % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = whole % SECONDS_PER_MINUTE;
  const parts = [hours > 0 && `${hours} h`, (hours > 0 || minutes > 0) && `${minutes} min`, `${seconds} s`];
  return parts.filter(Boolean).join(" ");
}

export const medianText = (row: Row) => (row.medianBps === null ? "none" : signedRate(row.medianBps));

/** "15 of 32 headlines received within 60 s" or "32 of 32 headlines, any lag". */
export function keptText(row: Row, compared: number): string {
  const head = `${row.n} of ${formatCount(compared, "headline")}`;
  return row.withinSeconds === null ? `${head}, any lag` : `${head} received within ${withinLabel(row.withinSeconds)}`;
}

/** The figure is gross and historical: nothing was executed, and the rule itself blocked some of these headlines. */
export function statusText(row: Row): string {
  return `Gross · historical · 0 executed · the rule blocked ${row.blocked} of these ${row.n}`;
}

/** What is counted apart and why. */
export function apartText(view: ReceivedWithin): string {
  return (
    `${formatCount(view.noPublishedTime, "headline")} with no publication time and ${view.negativeLag} received before ` +
    "the stated publication time: both are in Any only, never in a threshold row. " +
    `Late flag: ${formatCount(view.late, "headline")} of the rule reached the app too late to trade; the backtest ` +
    "skips them, so none is compared here."
  );
}

const utc = (iso: string) => formatUtcSecond(Math.floor(Date.parse(iso) / MS_PER_SECOND));

/** The slowest compared headline: both times in UTC and the lag between them. */
export function slowestText(slowest: NonNullable<ReceivedWithin["slowest"]>): string {
  return `published ${utc(slowest.publishedAt)}, received ${utc(slowest.ingestedAt)}: lag ${lagText(slowest.lagSeconds)} (${slowest.lagSeconds} s).`;
}

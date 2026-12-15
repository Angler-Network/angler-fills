import { formatUtcClock } from "@/lib/shared/format-time";
import { MS_PER_SECOND } from "@/lib/shared/time";

/** When a quote was read, to the minute: "07:31 UTC". */
function quoteClockText(iso: string): string {
  return `${formatUtcClock(Math.floor(Date.parse(iso) / MS_PER_SECOND)).slice(0, 5)} UTC`;
}

/** The quote every backtest trade pays: "Backtest quote (07:31 UTC)". */
export function backtestQuoteLabel(iso: string): string {
  return `Backtest quote (${quoteClockText(iso)})`;
}

/** A quote read later on request, which the backtest does not use: "Fresh quote (07:44 UTC) · does not change the backtest". */
export function freshQuoteLabel(iso: string): string {
  return `Fresh quote (${quoteClockText(iso)}) · does not change the backtest`;
}

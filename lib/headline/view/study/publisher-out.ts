import { formatCount, formatInteger } from "@/lib/shared/format";
import { isPricedTrade } from "@/lib/headline/engine/priced-trade";
import type { ByPublisher, PublisherGroup } from "@/lib/headline/study/publisher-schema";
import type { TradeResult } from "@/lib/headline/types";
import { signedRate } from "./study-view";

const NO_URL_LABEL = "no URL";
const NONE_LEFT_TEXT = "no headlines left";

export const domainLabel = (domain: string | null): string => domain ?? NO_URL_LABEL;

/** "cryptobriefing.com (12)": a choice of the list, with the headlines it leaves out. */
export const optionLabel = (group: PublisherGroup): string => `${domainLabel(group.domain)} (${group.out})`;

/** A median in bps as the page writes a move, or what stands in for it when no headline is left. */
export const medianText = (median: string | null): string => (median === null ? NONE_LEFT_TEXT : signedRate(median));

export type PublisherOutFigures = {
  label: string;
  value: string;
  /** "21 of 33 headlines left". */
  leftText: string;
  baselineValue: string;
  baselineText: string;
};

/** The large figure and the baseline beside it, for the domain chosen; with none chosen both read the whole sample. */
export function publisherOutFigures(view: ByPublisher, chosen: PublisherGroup | null): PublisherOutFigures {
  const { n, medianBps } = view.baseline;
  const left = chosen?.left ?? n;
  return {
    label:
      chosen === null ? "Median gross move, none left out" : `Median gross move without ${domainLabel(chosen.domain)}`,
    value: medianText(chosen === null ? medianBps : chosen.medianLeftBps),
    leftText: `${formatInteger(left)} of ${formatCount(n, "headline")} left`,
    baselineValue: medianText(medianBps),
    baselineText: `All ${formatCount(n, "headline")}, none left out`,
  };
}

/** What the figures are: gross moves of the past, of which none was executed, and how many of them the rule blocked. */
export function publisherScopeLine(trades: readonly TradeResult[]): string {
  const priced = trades.filter(isPricedTrade);
  const blocked = priced.filter((trade) => trade.status !== "taken").length;
  return `Gross · historical · 0 executed. The rule blocked ${formatInteger(blocked)} of these ${formatCount(priced.length, "headline")}.`;
}

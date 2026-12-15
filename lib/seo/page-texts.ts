import { formatCount, formatRateParts, formatUsd, formatUsdCompact } from "@/lib/shared/format";
import type { Finding } from "@/lib/landing/figures";
import { signedMoveOf } from "@/lib/landing/figures";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { shortAddress } from "@/lib/solana/tokens";

/**
 * What a page says about itself: the head of the page and the preview image. `figure` is the page's main figure, null
 * when there is none. `heading` is the title without the figure, which the preview image shows apart from it.
 */
export type PageMeta = {
  title: string;
  heading: string;
  description: string;
  figure: string | null;
};

function meta(heading: string, description: string, figure: string | null): PageMeta {
  return { title: heading, heading, description, figure };
}

export const SITE_NAME = "Angler Fills";

const DEFAULT_DESCRIPTION = "Trade the headline. Keep the move. News-triggered orders for Solana with a cost guard.";

/** The pool of the token that the swap card prices against, as the head reads it. */
export type SwapFacts = { symbol: string; poolName: string; liquidityUsd: string | null; readAt: string };

/** `2026-12-12`: the day of an ISO time, as the pages write dates. */
const dayOf = (iso: string): string => iso.slice(0, "yyyy-mm-dd".length);

export const SOURCE_LINE = "Data by CoinGecko";

export function landingMeta(finding: Finding | null): PageMeta {
  const title = `${SITE_NAME}: Trade the headline. Keep the move.`;
  if (finding === null) return meta(title, DEFAULT_DESCRIPTION, null);
  const move = signedMoveOf(finding.medianMoveBps).percent;
  const cost = formatRateParts(finding.medianCostBps).percent;
  return meta(
    title,
    `A news rule on ${finding.symbol}, tested on ${formatCount(finding.n, "headline")} and CoinGecko minute candles: the median move over ${finding.holdingMinutes} min was ${move} against a ${cost} round-trip cost (news to ${dayOf(finding.to)}).`,
    `${finding.symbol} ${move} median move, ${cost} cost`,
  );
}

export function headlineMeta(newsDays: number): PageMeta {
  return meta(
    "Headline orders: backtest a news rule on Solana",
    `Write a rule on news importance, test it on the last ${newsDays} days of Angler headlines and CoinGecko minute candles, then arm it behind a cost guard.`,
    `${newsDays} days of headlines`,
  );
}

export function swapMeta(facts: SwapFacts | null): PageMeta {
  if (facts === null) {
    return meta(
      "Swap a Solana token with the cost shown first",
      "Find a Solana token, see its price and pools, and swap it from your wallet with the expected cost and the share of the pool shown before you sign.",
      null,
    );
  }
  const liquidity = facts.liquidityUsd === null ? null : formatUsdCompact(facts.liquidityUsd);
  const read = `(CoinGecko, read ${dayOf(facts.readAt)})`;
  return meta(
    `Swap ${facts.symbol} with the cost shown first`,
    liquidity === null
      ? `Swap ${facts.symbol} on Solana with the expected cost and the share of the ${facts.poolName} pool shown before you sign ${read}.`
      : `Swap ${facts.symbol} on Solana: the card shows the expected cost and the share of the ${facts.poolName} pool, which holds ${liquidity} ${read}.`,
    liquidity === null ? facts.poolName : `${facts.poolName}: ${liquidity} liquidity`,
  );
}

export function reportEntryMeta(): PageMeta {
  return meta(
    "My fills: what your Solana swaps really cost",
    "Paste a wallet. For each swap, the fill price against the market price at that minute, and the cost of slippage and fees in dollars, by token, venue and day.",
    null,
  );
}

/** The report's totals in a phrase, or null when the report has no swap to total. */
function paidPhrase(report: WalletReport): string | null {
  const { overall } = report.totals;
  if (overall.swaps === 0) return null;
  return `paid ${formatUsd(overall.totalCost)} (${formatRateParts(overall.costBps).percent}) on ${formatCount(overall.swaps, "swap")}`;
}

/** Without a cached report there are no figures: the page builds the report when it is opened. */
export function reportMeta(wallet: string, report: WalletReport | undefined): PageMeta {
  const heading = `Execution report for ${shortAddress(wallet)}`;
  const paid = report === undefined ? null : paidPhrase(report);
  if (report === undefined || paid === null) {
    return meta(
      heading,
      `Every DEX swap of ${shortAddress(wallet)} against the market price at its minute, with the cost of slippage and fees in dollars. The page builds the report when you open it.`,
      null,
    );
  }
  const { overall } = report.totals;
  return {
    title: `${heading}: ${paid}`,
    heading,
    description: `What ${shortAddress(wallet)} ${paid}, in slippage and fees against the market price at each swap's minute, on ${formatUsd(overall.valueIn)} sold between ${dayOf(report.window.from)} and ${dayOf(report.window.to)} (CoinGecko, read ${dayOf(report.provenance.coingecko.readAt)}).`,
    figure: paid,
  };
}

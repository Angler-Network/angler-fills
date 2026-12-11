import { formatPercent, formatRate, formatUsd, formatUsdWhole } from "@/lib/format";
import type { GuardReason, GuardResult } from "@/lib/headline/arm/guard";
import { parseDecimal } from "@/lib/money";

/** One sentence per reason, each with the two numbers that were compared. */
export function reasonText(reason: GuardReason): string {
  switch (reason.kind) {
    case "cost_above_limit":
      return `The estimated cost of the round trip is ${formatRate(reason.estimatedCostBps)}, above the limit of ${formatRate(reason.limitBps)}.`;
    case "thin_liquidity":
      return `The trade is ${formatPercent(reason.tradeShare)} of the pool's liquidity, at or above the thin-liquidity share of ${formatPercent(reason.threshold)}.`;
    case "quote_impact_above_limit":
      return `The quote's own price impact for the entry is ${formatRate(reason.impactBps)}, above the limit of ${formatRate(reason.limitBps)}.`;
    case "price_unavailable":
      return `Coingecko gives no USD price for ${reason.missing.join(" and ")}, so the size and the network fee cannot be counted and the guard does not guess.`;
    case "liquidity_unknown":
      return "Coingecko gives no liquidity for this token's pool, so the risk cannot be checked.";
  }
}

function shortReason(reason: GuardReason): string {
  switch (reason.kind) {
    case "cost_above_limit":
      return `estimated cost ${formatRate(reason.estimatedCostBps)} is above your ${formatRate(reason.limitBps)} limit`;
    case "thin_liquidity":
      return `your trade is ${formatPercent(reason.tradeShare)} of the pool, at or above the ${formatPercent(reason.threshold)} thin-liquidity share`;
    case "quote_impact_above_limit":
      return `the quote's price impact of ${formatRate(reason.impactBps)} is above your ${formatRate(reason.limitBps)} limit`;
    case "price_unavailable":
      return `Coingecko gives no USD price for ${reason.missing.join(" and ")}`;
    case "liquidity_unknown":
      return "Coingecko gives no liquidity for this token's pool";
  }
}

/** The verdict in one sentence, with the numbers that decided it: "Allowed: estimated cost 0.29% (28.9 bps) is under your 0.50% (50 bps) limit." */
export function verdictSentence(guard: GuardResult): string {
  const { estimate, thin, reasons } = guard;
  if (guard.allowed) {
    return estimate === null
      ? "Allowed."
      : `Allowed: estimated cost ${formatRate(estimate.estimatedCostBps)} is under your ${formatRate(estimate.limitBps)} limit.`;
  }
  const first = reasons[0];
  const blocked = first === undefined ? "Blocked." : `Blocked: ${shortReason(first)}.`;
  if (estimate === null || thin.tradeShare === null || first?.kind === "thin_liquidity") return blocked;
  return `${blocked} Pool ${formatUsdWhole(estimate.poolLiquidityUsd)}; your trade is ${formatPercent(thin.tradeShare)} of it.`;
}

export type GuardRow = { label: string; value: string };

/** The inputs of the guard's decision, so a reader can redo it: the engine's estimate, the pool share and the quote's impact. */
export function guardRows(guard: GuardResult): GuardRow[] {
  const { estimate, thin } = guard;
  const rows: GuardRow[] = [];
  if (estimate !== null) {
    const fee = estimate.networkFee;
    rows.push(
      {
        label: "Pool liquidity (CG token pools, today's value)",
        value: formatUsdWhole(estimate.poolLiquidityUsd),
      },
      { label: "Entry impact (estimate, constant product)", value: formatUsd(estimate.entry.impactUsd) },
      { label: "Exit impact (estimate, constant product)", value: formatUsd(estimate.exit.impactUsd) },
      {
        label:
          fee.usdPerLeg === null ? "Network fee, two swaps" : "Network fee, two swaps (SOL price: CG token prices)",
        value: fee.usdPerLeg === null ? "not counted: no SOL price" : formatUsd(parseDecimal(fee.usdPerLeg).times(2)),
      },
      { label: "Estimated cost of the round trip", value: formatUsd(estimate.totalUsd) },
      {
        label: "Estimated cost against the limit",
        value: `${formatRate(estimate.estimatedCostBps)} / ${formatRate(estimate.limitBps)}`,
      },
    );
  }
  if (thin.tradeShare !== null) {
    rows.push({
      label: "Share of the pool against the thin share",
      value: `${formatPercent(thin.tradeShare)} / ${formatPercent(thin.threshold)}`,
    });
  }
  if (guard.quoteImpactBps !== null) {
    rows.push({
      label: "Quote's price impact (Jupiter quote, entry)",
      value: formatRate(guard.quoteImpactBps),
    });
  }
  return rows;
}

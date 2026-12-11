import { formatRate, formatUsd, formatUsdWhole } from "@/lib/format";
import type { GuardReason, GuardResult } from "@/lib/headline/arm/guard";
import { parseDecimal } from "@/lib/money";

const PERCENT = 100;
const SHARE_PLACES = 3;

function percent(fraction: string): string {
  return `${parseDecimal(fraction).times(PERCENT).toFixed(SHARE_PLACES)}%`;
}

/** One sentence per reason, each with the two numbers that were compared. */
export function reasonText(reason: GuardReason): string {
  switch (reason.kind) {
    case "cost_above_limit":
      return `The estimated cost of the round trip is ${formatRate(reason.estimatedCostBps)}, above the limit of ${formatRate(reason.limitBps)}.`;
    case "thin_liquidity":
      return `The trade is ${percent(reason.tradeShare)} of the pool's liquidity, at or above the thin-liquidity share of ${percent(reason.threshold)}.`;
    case "quote_impact_above_limit":
      return `The quote's own price impact for the entry is ${formatRate(reason.impactBps)}, above the limit of ${formatRate(reason.limitBps)}.`;
    case "price_unavailable":
      return `Coingecko gives no USD price for ${reason.missing.join(" and ")}, so the size and the network fee cannot be counted and the guard does not guess.`;
    case "liquidity_unknown":
      return "Coingecko gives no liquidity for this token's pool, so the risk cannot be checked.";
  }
}

export type GuardRow = { label: string; value: string };

/** The inputs of the guard's decision, so a judge can redo it: the engine's estimate, the pool share and the quote's impact. */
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
      value: `${percent(thin.tradeShare)} / ${percent(thin.threshold)}`,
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

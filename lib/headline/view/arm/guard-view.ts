import { formatPercent, formatRate, formatRateParts, formatUsd, formatUsdWhole } from "@/lib/shared/format";
import type { GuardReason, GuardResult, ImpactFrom } from "@/lib/headline/arm/trigger/guard";
import { parseDecimal } from "@/lib/shared/money";
import { edgeSentence, noEdgeComparison } from "../backtest/edge-text";

/** A rate with its bps to two places, for the boundary where the usual rounding prints one number for both sides. */
function formatRateExact(bps: string): string {
  const value = parseDecimal(bps);
  return `${value.div(100).toFixed(2)}% (${value.toFixed(2)} bps)`;
}

/**
 * The two sides of a comparison as text. When the usual rounding prints the same number for both, the bps show two
 * places, and a value that equals the limit says so: "above 0.50% (50 bps)" must never follow "0.50% (50 bps)".
 */
function compared(value: string, limit: string): { value: string; limit: string; equal: boolean } {
  const same = formatRate(value) === formatRate(limit);
  return {
    value: same ? formatRateExact(value) : formatRate(value),
    limit: same ? formatRateExact(limit) : formatRate(limit),
    equal: parseDecimal(value).eq(parseDecimal(limit)),
  };
}

/** "the liquidity of JUP / SOL on Meteora", or "the pool's liquidity" when the pool has no name. */
function liquidityOf(poolName: string | null): string {
  return poolName === null ? "the pool's liquidity" : `the liquidity of ${poolName}`;
}

/** One sentence per reason, each with the two numbers that were compared, and the pool whose liquidity a share is of. */
export function reasonText(reason: GuardReason, poolName: string | null): string {
  switch (reason.kind) {
    case "cost_above_limit": {
      const pair = compared(reason.estimatedCostBps, reason.limitBps);
      return `The estimated cost of the round trip is ${pair.value}, above the limit of ${pair.limit}.`;
    }
    case "no_edge":
      return `No edge. ${noEdgeComparison(reason)}`;
    case "thin_liquidity":
      return `The trade is ${formatPercent(reason.tradeShare)} of ${liquidityOf(poolName)}, at or above the thin-liquidity share of ${formatPercent(reason.threshold)}.`;
    case "quote_impact_above_limit": {
      const pair = compared(reason.impactBps, reason.limitBps);
      return `The quote's own price impact for the entry is ${pair.value}, above the limit of ${pair.limit}.`;
    }
    case "price_unavailable":
      return `Coingecko gives no USD price for ${reason.missing.join(" and ")}, so the size and the network fee cannot be counted and the guard does not guess.`;
    case "liquidity_unknown":
      return "Coingecko gives no liquidity for this token's pool, so the risk cannot be checked.";
  }
}

function shortReason(reason: GuardReason, poolName: string | null): string {
  switch (reason.kind) {
    case "cost_above_limit": {
      const pair = compared(reason.estimatedCostBps, reason.limitBps);
      return `estimated cost ${pair.value} is above your ${pair.limit} limit`;
    }
    case "no_edge":
      return `no edge. ${noEdgeComparison(reason)}`;
    case "thin_liquidity":
      return `your trade is ${formatPercent(reason.tradeShare)} of ${poolName ?? "the pool"}, at or above the ${formatPercent(reason.threshold)} thin-liquidity share`;
    case "quote_impact_above_limit": {
      const pair = compared(reason.impactBps, reason.limitBps);
      return `the quote's price impact of ${pair.value} is above your ${pair.limit} limit`;
    }
    case "price_unavailable":
      return `Coingecko gives no USD price for ${reason.missing.join(" and ")}`;
    case "liquidity_unknown":
      return "Coingecko gives no liquidity for this token's pool";
  }
}

/** The verdict in one sentence, with the numbers that decided it: "Allowed: estimated cost 0.29% (28.9 bps) is under your 0.50% (50 bps) limit." */
export function verdictSentence(guard: GuardResult, poolName: string | null): string {
  const { estimate, thin, reasons } = guard;
  if (guard.allowed) {
    if (estimate === null) return "Allowed.";
    const pair = compared(estimate.estimatedCostBps, estimate.limitBps);
    const cost = pair.equal
      ? `Allowed: estimated cost ${pair.value} equals your limit.`
      : `Allowed: estimated cost ${pair.value} is under your ${pair.limit} limit.`;
    return guard.edge?.verdict === "not_checked" ? `${cost} ${edgeSentence(guard.edge)}` : cost;
  }
  const first = reasons[0];
  if (first?.kind === "no_edge") return `Blocked: ${shortReason(first, poolName)}`;
  const blocked = first === undefined ? "Blocked." : `Blocked: ${shortReason(first, poolName)}.`;
  if (estimate === null || thin.tradeShare === null || first?.kind === "thin_liquidity") return blocked;
  const pool = poolName === null ? "Pool" : `Pool ${poolName},`;
  return `${blocked} ${pool} ${formatUsdWhole(estimate.poolLiquidityUsd)}; your trade is ${formatPercent(thin.tradeShare)} of it.`;
}

export type GuardRow = { label: string; value: string };

/** The source of each swap's impact, in the words of its row: the pool model only on the fallback with no quote. */
const IMPACT_SOURCE: Record<ImpactFrom, { entry: string; exit: string }> = {
  sized_quotes: {
    entry: "Entry impact (measured from Jupiter quotes at size and at the reference size)",
    exit: "Exit impact (measured from Jupiter quotes at size and at the reference size)",
  },
  quote_impact: {
    entry: "Entry impact (the Jupiter quote's own price impact)",
    exit: "Exit impact (the entry quote's price impact, counted again)",
  },
  pool_model: {
    entry: "Entry impact (fallback, no quote: constant product on the pool's liquidity)",
    exit: "Exit impact (fallback, no quote: constant product on the pool's liquidity)",
  },
};

/**
 * The inputs of the guard's decision, so a reader can redo it: the engine's estimate, the pool share and the quote's
 * impact. The liquidity and the share are of one pool, `poolName`, the pool the guard measured them on.
 */
export function guardRows(guard: GuardResult, poolName: string | null): GuardRow[] {
  const { estimate, thin } = guard;
  const rows: GuardRow[] = [];
  if (estimate !== null) {
    const fee = estimate.networkFee;
    rows.push(
      {
        label:
          poolName === null
            ? "Pool liquidity (CoinGecko token pools, today's value)"
            : `Liquidity of ${poolName} (CoinGecko token pools, today's value)`,
        value: formatUsdWhole(estimate.poolLiquidityUsd),
      },
      { label: IMPACT_SOURCE[guard.impactFrom].entry, value: formatUsd(estimate.entry.impactUsd) },
      { label: IMPACT_SOURCE[guard.impactFrom].exit, value: formatUsd(estimate.exit.impactUsd) },
      {
        label:
          fee.usdPerLeg === null
            ? "Network fee, two swaps"
            : "Network fee, two swaps (SOL price: CoinGecko token prices)",
        value: fee.usdPerLeg === null ? "not counted: no SOL price" : formatUsd(parseDecimal(fee.usdPerLeg).times(2)),
      },
      { label: "Estimated cost of the round trip", value: formatUsd(estimate.totalUsd) },
      {
        label: "Estimated cost against the limit",
        value: `${formatRate(estimate.estimatedCostBps)} / ${formatRate(estimate.limitBps)}`,
      },
    );
  }
  if (guard.edge !== null && guard.edge.medianMoveBps !== null) {
    rows.push({
      label: `Median move after ${guard.edge.holdingMinutes} min against the cost (backtest, n = ${guard.edge.n})`,
      value: `${formatRateParts(guard.edge.medianMoveBps).basis} / ${formatRateParts(guard.edge.costBps).basis}`,
    });
  }
  if (thin.tradeShare !== null) {
    rows.push({
      label: `Share of ${poolName ?? "the pool"} against the thin share`,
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

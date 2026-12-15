import { estimateTradeCost, isAboveLimit } from "@/lib/headline/engine/cost";
import { type EdgeCheck, type EdgeEvidence, edgeCheck } from "@/lib/headline/engine/edge";
import type { CostEstimate, Rule } from "@/lib/headline/types";
import { BPS_SCALE, parseDecimal, toDecimalString } from "@/lib/shared/money";
import { flagThinLiquidity, type ThinLiquidity } from "@/lib/shared/market/thin-liquidity";

export type GuardInput = {
  rule: Rule;
  /** The token's default pool. Null when Coingecko lists none. Its liquidity is today's `reserve_in_usd`, null when Coingecko gives none. */
  pool: { address: string; liquidityUsd: string | null } | null;
  networkFeeLamports: number;
  /** Null: the network fee is left out of the estimate, as in the backtest. */
  solPriceUsd: string | null;
  /** `THIN_LIQUIDITY_TRADE_SHARE`, the share the report and the swap card use. */
  thinShare: string;
  /** Jupiter's `priceImpactPct` of the quote for the rule's size, a fraction (0.01 is 1%). Null when no quote could be asked for. */
  quotePriceImpact: string | null;
  /** Coingecko's USD price of the paying token. Null: unknown. */
  payPriceUsd: string | null;
  /**
   * The share each swap costs, measured at the trigger from Jupiter alone: its share of the direct round trip
   * (`roundTripShares`), its own impact against a reference quote plus half the route's fees. The estimate prices both swaps with them. Null when
   * those quotes could not be read: the trigger quote's own `priceImpactPct` prices both then.
   */
  measured: { entry: string; exit: string } | null;
  /** The median move of the rule's headlines at its holding time, from the backtest of the rule. Null: no backtest figure, the edge is not checked. */
  edge: EdgeEvidence | null;
  /** Demo mode only: a missing price does not block, the size counts USDC at par and the fee is left out, and the page says so. */
  allowMissingPrices: boolean;
};

export type GuardReason =
  | { kind: "cost_above_limit"; estimatedCostBps: string; limitBps: string }
  | { kind: "no_edge"; costBps: string; medianMoveBps: string; n: number; holdingMinutes: number }
  | { kind: "thin_liquidity"; tradeShare: string; threshold: string }
  | { kind: "quote_impact_above_limit"; impactBps: string; limitBps: string }
  | { kind: "liquidity_unknown" }
  | { kind: "price_unavailable"; missing: ("USDC" | "SOL")[] };

/**
 * Where the impact of both swaps of the estimate comes from: `sized_quotes`, each swap measured from Jupiter quotes at
 * the size against a reference quote of the same pair; `quote_impact`, the trigger quote's own `priceImpactPct`, counted
 * for the exit too; `pool_model`, the fallback with no quote, constant product on the pool's liquidity.
 */
export type ImpactFrom = "sized_quotes" | "quote_impact" | "pool_model";

export type GuardResult = {
  allowed: boolean;
  /** Every reason that blocks. Empty when allowed. */
  reasons: GuardReason[];
  /** The backtest engine's estimate. Null when the pool has no liquidity figure. */
  estimate: CostEstimate | null;
  thin: ThinLiquidity;
  /** The edge check on the guard's own estimate. Null when it could not be made: no backtest figure or no estimate. */
  edge: EdgeCheck | null;
  /** The quote's own price impact of the entry swap in bps of the size. Null when there is no quote. */
  quoteImpactBps: string | null;
  /** Where the estimate's impact comes from, so the page labels it by its real source. */
  impactFrom: ImpactFrom;
};

/** The quote's price impact without its sign, as a share of the size. */
function ownImpact(priceImpact: string | null): string | null {
  return priceImpact === null ? null : toDecimalString(parseDecimal(priceImpact).abs());
}

/** Where the estimate's impact comes from: the sized quotes, the quote's own impact, or the pool model. */
function impactFromOf(input: GuardInput): ImpactFrom {
  if (input.measured !== null) return "sized_quotes";
  if (input.quotePriceImpact !== null) return "quote_impact";
  return "pool_model";
}

/**
 * Decides whether an armed rule may ask the wallet to sign. Four checks, and any one blocks:
 *  1. the engine's `estimateTradeCost` on the pool's current liquidity, against the rule's limit: the one estimate the
 *     backtest gates on, so a trade the backtest would block is blocked here;
 *  2. the thin-liquidity flag, at the report's and the swap card's share: the size against the liquidity of `pool`, the
 *     backtest's cost pool, the one pool whose liquidity the page shows beside the decision;
 *  3. the quote's own price impact for the entry swap against the same limit: the engine's figure is a model of the pool,
 *     the quote is what the route would really pay, and an entry alone above the whole round trip's limit cannot pass.
 *  4. the edge: the round-trip cost of check 1 against the median move that the rule's backtest measured at its holding
 *     time. A trade whose cost is above what the rule's headlines moved the price on average does not pay, whatever the
 *     limit. Not checked under `minSample` priced headlines.
 * No liquidity figure blocks too: the risk cannot be checked. So does a missing USD price of USDC or SOL outside demo
 * mode: with it the size and the network fee would be guesses, and a guess can let a trade above the limit through. Throws `HeadlineInputError` for input the engine refuses.
 */
export function runGuard(input: GuardInput): GuardResult {
  const { rule, thinShare } = input;
  const liquidityUsd = input.pool?.liquidityUsd ?? null;
  const size = parseDecimal(rule.sizeUsd);
  const limit = parseDecimal(rule.maxCostBps);
  const quoteImpactBps =
    input.quotePriceImpact === null ? null : parseDecimal(input.quotePriceImpact).abs().times(BPS_SCALE);
  const thin = flagThinLiquidity(size, liquidityUsd, thinShare);
  const reasons: GuardReason[] = [];

  let estimate: CostEstimate | null = null;
  let edge: EdgeCheck | null = null;
  if (input.pool === null || liquidityUsd === null) {
    reasons.push({ kind: "liquidity_unknown" });
  } else {
    estimate = estimateTradeCost(
      rule,
      { address: input.pool.address, liquidityUsd },
      {
        networkFeeLamports: input.networkFeeLamports,
        solPriceUsd: input.solPriceUsd,
        quotedImpact: input.measured?.entry ?? ownImpact(input.quotePriceImpact),
        quotedExitImpact: input.measured?.exit ?? null,
      },
    );
    if (input.edge !== null) edge = edgeCheck(input.edge, estimate.estimatedCostBps);
    if (isAboveLimit(estimate)) {
      reasons.push({
        kind: "cost_above_limit",
        estimatedCostBps: estimate.estimatedCostBps,
        limitBps: estimate.limitBps,
      });
    }
  }
  if (edge?.verdict === "no_edge" && edge.medianMoveBps !== null) {
    reasons.push({
      kind: "no_edge",
      costBps: edge.costBps,
      medianMoveBps: edge.medianMoveBps,
      n: edge.n,
      holdingMinutes: edge.holdingMinutes,
    });
  }
  if (thin.flagged === true && thin.tradeShare !== null) {
    reasons.push({ kind: "thin_liquidity", tradeShare: thin.tradeShare, threshold: thin.threshold });
  }
  const missing: ("USDC" | "SOL")[] = [
    ...(input.payPriceUsd === null ? (["USDC"] as const) : []),
    ...(input.solPriceUsd === null ? (["SOL"] as const) : []),
  ];
  if (missing.length > 0 && !input.allowMissingPrices) reasons.push({ kind: "price_unavailable", missing });
  if (quoteImpactBps !== null && quoteImpactBps.gt(limit)) {
    reasons.push({
      kind: "quote_impact_above_limit",
      impactBps: toDecimalString(quoteImpactBps),
      limitBps: toDecimalString(limit),
    });
  }
  return {
    allowed: reasons.length === 0,
    reasons,
    estimate,
    thin,
    edge,
    quoteImpactBps: quoteImpactBps === null ? null : toDecimalString(quoteImpactBps),
    impactFrom: impactFromOf(input),
  };
}

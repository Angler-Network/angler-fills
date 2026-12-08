import { estimateTradeCost, isAboveLimit } from "@/lib/headline/cost";
import type { CostEstimate, Rule } from "@/lib/headline/types";
import { BPS_SCALE, parseDecimal, toDecimalString } from "@/lib/money";
import { flagThinLiquidity, type ThinLiquidity } from "@/lib/report/thin-liquidity";

export type GuardInput = {
  rule: Rule;
  /** The token's default pool. Null when Coingecko lists none. Its liquidity is today's `reserve_in_usd`, null when Coingecko gives none. */
  pool: { address: string; liquidityUsd: string | null } | null;
  networkFeeLamports: number;
  /** Null: the network fee is left out of the estimate, as in the backtest. */
  solPriceUsd: string | null;
  /** `THIN_LIQUIDITY_TRADE_SHARE`, the share the report and the swap card use. */
  thinShare: string;
  /** Jupiter's `priceImpactPct` of the quote for the rule's size, a fraction (0.01 is 1%). */
  quotePriceImpact: string;
};

export type GuardReason =
  | { kind: "cost_above_limit"; estimatedCostBps: string; limitBps: string }
  | { kind: "thin_liquidity"; tradeShare: string; threshold: string }
  | { kind: "quote_impact_above_limit"; impactBps: string; limitBps: string }
  | { kind: "liquidity_unknown" };

export type GuardResult = {
  allowed: boolean;
  /** Every reason that blocks. Empty when allowed. */
  reasons: GuardReason[];
  /** The backtest engine's estimate. Null when the pool has no liquidity figure. */
  estimate: CostEstimate | null;
  thin: ThinLiquidity;
  /** The quote's own price impact of the entry swap in bps of the size. */
  quoteImpactBps: string;
};

/**
 * Decides whether an armed rule may ask the wallet to sign. Three checks, and any one blocks:
 *  1. the engine's `estimateTradeCost` on the pool's current liquidity, against the rule's limit: the one estimate the
 *     backtest gates on, so a trade the backtest would block is blocked here;
 *  2. the thin-liquidity flag of the report and the swap card: the size against the pool's liquidity;
 *  3. the quote's own price impact for the entry swap against the same limit: the engine's figure is a model of the pool,
 *     the quote is what the route would really pay, and an entry alone above the whole round trip's limit cannot pass.
 * No liquidity figure blocks too: the risk cannot be checked. Throws `HeadlineInputError` for input the engine refuses.
 */
export function runGuard(input: GuardInput): GuardResult {
  const { rule, thinShare } = input;
  const liquidityUsd = input.pool?.liquidityUsd ?? null;
  const size = parseDecimal(rule.sizeUsd);
  const limit = parseDecimal(rule.maxCostBps);
  const quoteImpactBps = parseDecimal(input.quotePriceImpact).abs().times(BPS_SCALE);
  const thin = flagThinLiquidity(size, liquidityUsd, thinShare);
  const reasons: GuardReason[] = [];

  let estimate: CostEstimate | null = null;
  if (input.pool === null || liquidityUsd === null) {
    reasons.push({ kind: "liquidity_unknown" });
  } else {
    estimate = estimateTradeCost(
      rule,
      { address: input.pool.address, liquidityUsd },
      { networkFeeLamports: input.networkFeeLamports, solPriceUsd: input.solPriceUsd },
    );
    if (isAboveLimit(estimate)) {
      reasons.push({
        kind: "cost_above_limit",
        estimatedCostBps: estimate.estimatedCostBps,
        limitBps: estimate.limitBps,
      });
    }
  }
  if (thin.flagged === true && thin.tradeShare !== null) {
    reasons.push({ kind: "thin_liquidity", tradeShare: thin.tradeShare, threshold: thin.threshold });
  }
  if (quoteImpactBps.gt(limit)) {
    reasons.push({
      kind: "quote_impact_above_limit",
      impactBps: toDecimalString(quoteImpactBps),
      limitBps: toDecimalString(limit),
    });
  }
  return { allowed: reasons.length === 0, reasons, estimate, thin, quoteImpactBps: toDecimalString(quoteImpactBps) };
}

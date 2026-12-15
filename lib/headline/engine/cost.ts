import type Decimal from "decimal.js";
import { LAMPORTS_PER_SOL } from "@/lib/shared/market/swap-cost";
import { Money, parseDecimal, ratioToBps, toDecimalString } from "@/lib/shared/money";
import { validateInput } from "./validate";
import type { CostEstimate, CostParams, FeeParams, LegCost, NetworkFee, Pool, RealisedCost, Rule } from "../types";

const TWO = new Money(2);

/**
 * Impact of one swap of `size` USD in a pool of `liquidity` USD, constant product x * y = k. `reserve_in_usd` is the
 * value of both sides of the pool, so each side holds half of it (that is the reason for the 2). Against a side of L / 2:
 *   value_out = (L / 2) x S / (L / 2 + S)
 *   impact    = (S - value_out) / S = 2S / (L + 2S)
 * The pool's LP fee is not known per pool and is not part of the estimate.
 */
export function legCost(size: Decimal, liquidity: Decimal): LegCost {
  const impactFraction = size.times(TWO).div(liquidity.plus(size.times(TWO)));
  return {
    sizeUsd: toDecimalString(size),
    impactFraction: toDecimalString(impactFraction),
    impactUsd: toDecimalString(size.times(impactFraction)),
  };
}

/** One swap at the quote's share of the size: the quote was read for the rule's size, and the share is kept for other sizes. */
function quotedLeg(size: Decimal, impactFraction: Decimal): LegCost {
  return {
    sizeUsd: toDecimalString(size),
    impactFraction: toDecimalString(impactFraction),
    impactUsd: toDecimalString(size.times(impactFraction)),
  };
}

function networkFee(params: FeeParams): NetworkFee {
  if (params.solPriceUsd === null) {
    return { lamports: params.networkFeeLamports, usdPerLeg: null, solPriceUsd: null };
  }
  const solPrice = parseDecimal(params.solPriceUsd);
  const usd = new Money(params.networkFeeLamports).div(LAMPORTS_PER_SOL).times(solPrice);
  return {
    lamports: params.networkFeeLamports,
    usdPerLeg: toDecimalString(usd),
    solPriceUsd: toDecimalString(solPrice),
  };
}

function totalOf(entry: LegCost, exit: LegCost, fee: NetworkFee): Decimal {
  const feePerLeg = fee.usdPerLeg === null ? new Money(0) : parseDecimal(fee.usdPerLeg);
  return parseDecimal(entry.impactUsd).plus(parseDecimal(exit.impactUsd)).plus(feePerLeg.times(2));
}

/**
 * Cost the app can know before the trade: entry and exit, both at the rule's size. The cost limit is checked against it.
 * A trade is two swaps, and each pays the impact and the network fee. The impact is the live quote's share when there
 * is a quote, the entry and the exit each at the share its own direction of the pair costs in today's quotes, else the
 * pool model on the pool's reserve.
 * Throws `HeadlineInputError` on invalid input.
 */
export function estimateTradeCost(rule: Rule, pool: Pool, params: CostParams): CostEstimate {
  const validRule = validateInput(rule, pool, params);
  const size = parseDecimal(validRule.sizeUsd);
  const liquidity = parseDecimal(pool.liquidityUsd);
  const quoted = params.quotedImpact;
  const entry = quoted === null ? legCost(size, liquidity) : quotedLeg(size, parseDecimal(quoted));
  const exitShare = params.quotedExitImpact ?? quoted;
  const exit = exitShare === null ? entry : quotedLeg(size, parseDecimal(exitShare));
  const fee = networkFee(params);
  const total = totalOf(entry, exit, fee);
  return {
    sizeUsd: toDecimalString(size),
    poolLiquidityUsd: toDecimalString(liquidity),
    liquidityAsOf: "today",
    impactSource: quoted === null ? "pool_model" : "quote",
    networkFee: fee,
    entry,
    exit,
    totalUsd: toDecimalString(total),
    estimatedCostBps: toDecimalString(ratioToBps(total, size)),
    limitBps: toDecimalString(parseDecimal(validRule.maxCostBps)),
  };
}

/** What one swap of `sizeUsd` costs now in a pool of `poolLiquidityUsd`: its impact and its network fee, one leg of a trade. */
export function estimateSwapCost(
  sizeUsd: string,
  poolLiquidityUsd: string,
  params: FeeParams,
): { leg: LegCost; networkFee: NetworkFee; totalUsd: string; totalBps: string } {
  const size = parseDecimal(sizeUsd);
  const leg = legCost(size, parseDecimal(poolLiquidityUsd));
  const fee = networkFee(params);
  const feeUsd = fee.usdPerLeg === null ? new Money(0) : parseDecimal(fee.usdPerLeg);
  const total = parseDecimal(leg.impactUsd).plus(feeUsd);
  return { leg, networkFee: fee, totalUsd: toDecimalString(total), totalBps: toDecimalString(ratioToBps(total, size)) };
}

/** The estimate redone for an exit that sells `exitSize` USD, which is the size times exit price over entry price. */
export function realisedCost(estimate: CostEstimate, exitSize: Decimal): RealisedCost {
  const exit =
    estimate.impactSource === "quote"
      ? quotedLeg(exitSize, parseDecimal(estimate.exit.impactFraction))
      : legCost(exitSize, parseDecimal(estimate.poolLiquidityUsd));
  const total = totalOf(estimate.entry, exit, estimate.networkFee);
  return {
    entry: estimate.entry,
    exit,
    totalUsd: toDecimalString(total),
    totalBps: toDecimalString(ratioToBps(total, parseDecimal(estimate.sizeUsd))),
  };
}

export function isAboveLimit(estimate: CostEstimate): boolean {
  return parseDecimal(estimate.estimatedCostBps).gt(parseDecimal(estimate.limitBps));
}

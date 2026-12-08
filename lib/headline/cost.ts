import { LAMPORTS_PER_SOL } from "@/lib/report/swap-cost";
import { Money, parseDecimal, ratioToBps, toDecimalString } from "@/lib/money";
import type { CostParams, NetworkFee, Pool, Rule, TradeCost } from "./types";

/** Entry swap and exit swap. Each pays the price impact and the network fee. */
export const ROUND_TRIP_LEGS = 2;

const TWO = new Money(2);

/**
 * Estimated cost of the round trip of `rule.sizeUsd` in a pool, from the pool's liquidity and nothing else.
 * Constant product x * y = k. `reserve_in_usd` is the value of both sides of the pool, so each side holds half of it
 * (that is the reason for the 2). A leg of size S against a side of L / 2:
 *   value_out = (L / 2) x S / (L / 2 + S)
 *   impact    = (S - value_out) / S = 2S / (L + 2S)
 * The pool's LP fee is not known per pool and is not part of the estimate.
 */
export function estimateTradeCost(rule: Rule, pool: Pool, params: CostParams): TradeCost {
  const size = parseDecimal(rule.sizeUsd);
  const liquidity = parseDecimal(pool.liquidityUsd);
  if (liquidity.isNegative()) {
    throw new Error(`Pool liquidity cannot be negative: "${pool.liquidityUsd}"`);
  }
  const impactFraction = size.times(TWO).div(liquidity.plus(size.times(TWO)));
  const impactUsdPerLeg = size.times(impactFraction);
  const fee = networkFee(params);
  const feeUsdPerLeg = fee.usdPerLeg === null ? new Money(0) : parseDecimal(fee.usdPerLeg);
  const total = impactUsdPerLeg.plus(feeUsdPerLeg).times(ROUND_TRIP_LEGS);
  return {
    sizeUsd: toDecimalString(size),
    poolLiquidityUsd: toDecimalString(liquidity),
    liquidityAsOf: "today",
    impactFraction: toDecimalString(impactFraction),
    impactUsdPerLeg: toDecimalString(impactUsdPerLeg),
    networkFee: fee,
    legs: ROUND_TRIP_LEGS,
    totalUsd: toDecimalString(total),
    totalBps: toDecimalString(ratioToBps(total, size)),
    limitBps: toDecimalString(parseDecimal(rule.maxCostBps)),
  };
}

function networkFee(params: CostParams): NetworkFee {
  const solPrice = params.solPriceUsd === null ? null : parseDecimal(params.solPriceUsd);
  if (solPrice === null || !solPrice.gt(0)) {
    return { lamports: params.networkFeeLamports, usdPerLeg: null, solPriceUsd: null };
  }
  const usd = new Money(params.networkFeeLamports).div(LAMPORTS_PER_SOL).times(solPrice);
  return {
    lamports: params.networkFeeLamports,
    usdPerLeg: toDecimalString(usd),
    solPriceUsd: toDecimalString(solPrice),
  };
}

export function isAboveLimit(cost: TradeCost): boolean {
  return parseDecimal(cost.totalBps).gt(parseDecimal(cost.limitBps));
}

import type Decimal from "decimal.js";
import { BPS_SCALE, parseDecimal, toDecimalString } from "../money";
import { SECONDS_PER_MINUTE } from "@/lib/time";
import type { MarketPrice } from "./market-price";

/** How far the fill is from the fill the two benchmarks imply. A large deviation alone only gets a flag. */
export type PriceDeviation = {
  /** `|fill - benchmark fill| / benchmark fill x 10000`. */
  bps: string;
  maxBps: number;
  flagged: boolean;
};

/** Why a swap's market price cannot be trusted. Each reason carries the inputs and the limits of its comparison. */
export type UnreliableReason =
  | { rule: "stale_price"; side: "sold_token" | "bought_token"; ageSeconds: number | null; maxAgeSeconds: number }
  | {
      rule: "thin_pool_far_fill";
      poolLiquidityUsd: string;
      minPoolLiquidityUsd: string;
      deviationBps: string;
      maxPriceDeviationBps: number;
    };

export type ReliabilityParams = {
  marketPriceMaxGapMinutes: number;
  /** Decimal string in USD. */
  minPoolLiquidityUsd: string;
  maxPriceDeviationBps: number;
};

/**
 * fill / benchmark fill = value_in / value_out, so the check needs no division:
 * |in - out| x 10000 > max x out. Equal to the limit passes.
 */
export function priceDeviation(valueIn: Decimal, valueOut: Decimal, maxBps: number): PriceDeviation {
  const gap = valueIn.minus(valueOut).abs();
  return {
    bps: toDecimalString(gap.div(valueOut).times(BPS_SCALE)),
    maxBps,
    flagged: gap.times(BPS_SCALE).gt(valueOut.times(maxBps)),
  };
}

type ReliabilityInput = {
  soldBenchmark: MarketPrice;
  boughtBenchmark: MarketPrice;
  poolLiquidityUsd: string | null;
  deviation: PriceDeviation;
};

/**
 * The rules of docs/architecture.md, step 6. Every rule that fails is returned, so the row shows all of them.
 * Unknown pool liquidity is not low liquidity. A deviation alone, or low liquidity alone, is not a reason.
 */
export function unreliableReasons(input: ReliabilityInput, params: ReliabilityParams): UnreliableReason[] {
  const reasons: UnreliableReason[] = [];

  const maxAgeSeconds = params.marketPriceMaxGapMinutes * SECONDS_PER_MINUTE;
  const sides = [
    ["sold_token", input.soldBenchmark],
    ["bought_token", input.boughtBenchmark],
  ] as const;
  for (const [side, benchmark] of sides) {
    if (benchmark.ageSeconds === null || benchmark.ageSeconds > maxAgeSeconds) {
      reasons.push({ rule: "stale_price", side, ageSeconds: benchmark.ageSeconds, maxAgeSeconds });
    }
  }

  const { poolLiquidityUsd, deviation } = input;
  if (poolLiquidityUsd !== null && parseDecimal(poolLiquidityUsd).lt(params.minPoolLiquidityUsd) && deviation.flagged) {
    reasons.push({
      rule: "thin_pool_far_fill",
      poolLiquidityUsd,
      minPoolLiquidityUsd: params.minPoolLiquidityUsd,
      deviationBps: deviation.bps,
      maxPriceDeviationBps: deviation.maxBps,
    });
  }

  return reasons;
}

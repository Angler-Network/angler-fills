import type Decimal from "decimal.js";
import { BPS_SCALE, parseDecimal, toDecimalString } from "../money";
import { SECONDS_PER_MINUTE } from "@/lib/time";
import type { MarketPrice } from "./market-price";

/** Why a swap's market price cannot be trusted. Each reason carries the inputs of its comparison. */
export type UnreliableReason =
  | { rule: "low_liquidity"; poolLiquidityUsd: string; minPoolLiquidityUsd: string }
  | { rule: "stale_price"; side: "sold_token" | "bought_token"; ageSeconds: number | null; maxAgeSeconds: number }
  | {
      rule: "price_deviation";
      /** Sold token per bought token the swap executed at, and the same ratio from the two benchmarks. */
      fillPrice: string;
      benchmarkFillPrice: string;
      deviationBps: string;
      maxPriceDeviationBps: number;
    };

export type ReliabilityParams = {
  marketPriceMaxGapMinutes: number;
  /** Decimal string in USD. */
  minPoolLiquidityUsd: string;
  maxPriceDeviationBps: number;
};

export type ReliabilityInput = {
  fillPrice: Decimal;
  soldBenchmark: MarketPrice;
  boughtBenchmark: MarketPrice;
  valueIn: Decimal;
  valueOut: Decimal;
  poolLiquidityUsd: string | null;
};

/**
 * The rules of docs/architecture.md, in step 6. Every rule that fails is returned, so the row shows all of them.
 * Unknown pool liquidity is not a reason: it is shown as unknown, as in the thin-liquidity check.
 */
export function unreliableReasons(input: ReliabilityInput, params: ReliabilityParams): UnreliableReason[] {
  const reasons: UnreliableReason[] = [];

  if (input.poolLiquidityUsd !== null && parseDecimal(input.poolLiquidityUsd).lt(params.minPoolLiquidityUsd)) {
    reasons.push({
      rule: "low_liquidity",
      poolLiquidityUsd: input.poolLiquidityUsd,
      minPoolLiquidityUsd: params.minPoolLiquidityUsd,
    });
  }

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

  // fill / benchmark fill = value_in / value_out, so the comparison needs no division: |in - out| x 10000 > max x out.
  const gap = input.valueIn.minus(input.valueOut).abs();
  if (gap.times(BPS_SCALE).gt(input.valueOut.times(params.maxPriceDeviationBps))) {
    reasons.push({
      rule: "price_deviation",
      fillPrice: toDecimalString(input.fillPrice),
      benchmarkFillPrice: toDecimalString(parseDecimal(input.boughtBenchmark.price).div(input.soldBenchmark.price)),
      deviationBps: toDecimalString(gap.div(input.valueOut).times(BPS_SCALE)),
      maxPriceDeviationBps: params.maxPriceDeviationBps,
    });
  }

  return reasons;
}

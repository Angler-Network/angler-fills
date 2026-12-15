import type Decimal from "decimal.js";
import { BPS_SCALE, toDecimalString } from "../../shared/money";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";
import type { MarketPrice } from "../../shared/market/market-price";

/** How far the fill is from the fill the two benchmarks imply. A large deviation makes the market price unreliable. */
export type PriceDeviation = {
  /** `|fill - benchmark fill| / benchmark fill x 10000`. */
  bps: string;
  maxBps: number;
  flagged: boolean;
};

/** Why a swap's market price cannot be trusted. Each reason carries the inputs and the limits of its comparison. */
export type UnreliableReason =
  | { rule: "stale_price"; side: "sold_token" | "bought_token"; ageSeconds: number | null; maxAgeSeconds: number }
  | { rule: "far_fill"; deviationBps: string; maxPriceDeviationBps: number };

export type ReliabilityParams = {
  marketPriceMaxGapMinutes: number;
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
  deviation: PriceDeviation;
};

/**
 * The rules of docs/architecture.md, step 6. Every rule that fails is returned, so the row shows all of them.
 * A fill far from the benchmarks is a reason whatever the pool depth: the benchmark is the previous minute's close,
 * and a pool that moved inside the minute makes it a wrong market price, not a wrong cost.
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

  const { deviation } = input;
  if (deviation.flagged) {
    reasons.push({ rule: "far_fill", deviationBps: deviation.bps, maxPriceDeviationBps: deviation.maxBps });
  }

  return reasons;
}

import { describe, expect, it } from "vitest";
import { computeSwapCost } from "./swap-cost";
import { afterIdle, candle, marketData, MINUTE, PARAMS, prevCandle, swap, TOKEN_A, USDC } from "./test-helpers";
import type { SwapMarketData } from "./types";

// The limits of PARAMS: pool liquidity 1000 USD, a price at most 15 minutes old, a fill at most 1000 bps off.
const LIMIT_MINUTES = PARAMS.marketPriceMaxGapMinutes;

// 110 USDC for 0.5 token: value_in 110, and value_out 0.5 x the price of the token.
const trade = swap({ sold: { address: USDC, amount: "110" }, bought: { address: TOKEN_A, amount: "0.5" } });
const tokenAt = (price: string): Partial<SwapMarketData> => ({
  soldCandles: prevCandle("1"),
  boughtCandles: prevCandle(price),
});
// Token at 200: value_out 100, 1000 bps off, exactly at the limit. At 199.99 it is just past it. At 250 the fill beats the market.
const AT_LIMIT = tokenAt("200");
const PAST_LIMIT = tokenAt("199.99");
const PAST_LIMIT_GAIN = tokenAt("250");

type Case = {
  name: string;
  data: Partial<SwapMarketData>;
  swap?: ReturnType<typeof swap>;
  status: "priced" | "unreliable_market_price";
  /** The rules that fail, in order. */
  rules?: string[];
  /** The flag next to the cost. */
  largeDeviation?: boolean;
};

describe("a market price that cannot be trusted", () => {
  it.each<Case>([
    { name: "a fresh price in a deep pool", data: {}, status: "priced", largeDeviation: false },
    { name: "a price as old as the limit", data: afterIdle(LIMIT_MINUTES), status: "priced" },
    {
      name: "a price one minute older than the limit, on both sides",
      data: afterIdle(LIMIT_MINUTES + 1),
      status: "unreliable_market_price",
      rules: ["stale_price", "stale_price"],
    },
    {
      name: "no candle before the swap",
      data: { soldCandles: [candle(MINUTE, "1", "1")], boughtCandles: prevCandle("199.5") },
      status: "unreliable_market_price",
      rules: ["stale_price"],
    },
    { name: "a thin pool and a fair fill", data: { poolLiquidityUsd: "10" }, status: "priced", largeDeviation: false },
    { name: "a pool of zero liquidity and a fair fill", data: { poolLiquidityUsd: "0" }, status: "priced" },
    {
      name: "a deep pool and a fill at the deviation limit",
      data: AT_LIMIT,
      swap: trade,
      status: "priced",
      largeDeviation: false,
    },
    {
      name: "a deep pool and a fill past the limit, a cost: kept, flagged",
      data: PAST_LIMIT,
      swap: trade,
      status: "priced",
      largeDeviation: true,
    },
    {
      name: "a deep pool and a fill past the limit, a gain: kept, flagged",
      data: PAST_LIMIT_GAIN,
      swap: trade,
      status: "priced",
      largeDeviation: true,
    },
    {
      name: "a pool just below the minimum and a fill past the limit",
      data: { ...PAST_LIMIT, poolLiquidityUsd: "999.99" },
      swap: trade,
      status: "unreliable_market_price",
      rules: ["thin_pool_far_fill"],
      largeDeviation: true,
    },
    {
      name: "a pool just below the minimum and a gain past the limit",
      data: { ...PAST_LIMIT_GAIN, poolLiquidityUsd: "999.99" },
      swap: trade,
      status: "unreliable_market_price",
      rules: ["thin_pool_far_fill"],
    },
    {
      name: "a pool at the minimum and a fill past the limit",
      data: { ...PAST_LIMIT, poolLiquidityUsd: "1000" },
      swap: trade,
      status: "priced",
      largeDeviation: true,
    },
    {
      name: "a thin pool and a fill at the limit",
      data: { ...AT_LIMIT, poolLiquidityUsd: "10" },
      swap: trade,
      status: "priced",
      largeDeviation: false,
    },
    {
      name: "an unknown liquidity and a fill past the limit",
      data: { ...PAST_LIMIT, poolLiquidityUsd: null },
      swap: trade,
      status: "priced",
      largeDeviation: true,
    },
    {
      name: "an old price in a thin pool with a far fill, like the dust swaps of the acceptance pass",
      data: { ...afterIdle(20, "250"), poolLiquidityUsd: "2.87" },
      status: "unreliable_market_price",
      rules: ["stale_price", "stale_price", "thin_pool_far_fill"],
      largeDeviation: true,
    },
  ])("$name", ({ data, swap: made, status, rules, largeDeviation }) => {
    const result = computeSwapCost(made ?? swap(), marketData(data), PARAMS);
    expect(result.status).toBe(status);
    if (result.status === "unreliable_market_price") {
      expect(result.reasons.map((reason) => reason.rule)).toEqual(rules);
    }
    if (result.status === "priced" || result.status === "unreliable_market_price") {
      if (largeDeviation !== undefined) expect(result.deviation.flagged).toBe(largeDeviation);
    }
  });

  it("shows the cost the method gives, and the inputs and limits of each failed rule", () => {
    const result = computeSwapCost(trade, marketData({ ...PAST_LIMIT_GAIN, poolLiquidityUsd: "2.87" }), PARAMS);
    expect(result).toMatchObject({
      status: "unreliable_market_price",
      fillPrice: "220",
      valueIn: "110",
      valueOut: "125",
      priceCost: "-15",
      totalCost: "-14.99925",
      soldBenchmark: { price: "1", ageSeconds: 0 },
      boughtBenchmark: { price: "250", ageSeconds: 0 },
      thinLiquidity: { poolLiquidityUsd: "2.87" },
      deviation: { bps: "1200", maxBps: 1000, flagged: true },
      reasons: [
        {
          rule: "thin_pool_far_fill",
          poolLiquidityUsd: "2.87",
          minPoolLiquidityUsd: "1000",
          deviationBps: "1200",
          maxPriceDeviationBps: 1000,
        },
      ],
    });
  });
});

import { describe, expect, it } from "vitest";
import { computeSwapCost } from "./swap-cost";
import { candle, marketData, MINUTE, PARAMS, prevCandle, swap, TOKEN_A, USDC } from "./test-helpers";
import type { SwapMarketData } from "./types";

// The limits of PARAMS: pool liquidity 1000 USD, a candle price at most 15 minutes old, a fill at most 1000 bps off.
const LIMIT_MINUTES = PARAMS.marketPriceMaxGapMinutes;

/** Both sides priced from the open of the swap's own minute, after a candle that ended `idleMinutes` before it. */
function afterIdle(idleMinutes: number, boughtPrice = "199.5"): Partial<SwapMarketData> {
  const at = (price: string) => [candle(MINUTE - (idleMinutes + 1) * 60, price, price), candle(MINUTE, price, price)];
  return { soldCandles: at("1"), boughtCandles: at(boughtPrice) };
}

// 110 USDC for 0.5 token at 200: value_in 110, value_out 100 at the benchmark below.
const tenPercentOff = swap({ sold: { address: USDC, amount: "110" }, bought: { address: TOKEN_A, amount: "0.5" } });
const bought = (price: string) => ({ soldCandles: prevCandle("1"), boughtCandles: prevCandle(price) });

describe("a market price that cannot be trusted", () => {
  it.each([
    { name: "liquidity at the minimum", data: { poolLiquidityUsd: "1000" }, rules: [] },
    { name: "liquidity just below the minimum", data: { poolLiquidityUsd: "999.99" }, rules: ["low_liquidity"] },
    { name: "liquidity of zero", data: { poolLiquidityUsd: "0" }, rules: ["low_liquidity"] },
    { name: "liquidity unknown", data: { poolLiquidityUsd: null }, rules: [] },
    { name: "price as old as the limit", data: afterIdle(LIMIT_MINUTES), rules: [] },
    {
      name: "price one minute older than the limit",
      data: afterIdle(LIMIT_MINUTES + 1),
      rules: ["stale_price", "stale_price"],
    },
    {
      name: "no candle before the swap",
      data: { soldCandles: [candle(MINUTE, "1", "1")], boughtCandles: prevCandle("199.5") },
      rules: ["stale_price"],
    },
    { name: "fill exactly at the deviation limit", data: bought("200"), swap: tenPercentOff, rules: [] },
    {
      name: "fill past the limit, cost above zero",
      data: bought("199.99"),
      swap: tenPercentOff,
      rules: ["price_deviation"],
    },
    {
      name: "fill past the limit, cost below zero",
      data: bought("250"),
      swap: tenPercentOff,
      rules: ["price_deviation"],
    },
    {
      name: "a thin pool with an old price and a far fill, like the dust swaps of the acceptance pass",
      data: { ...afterIdle(20, "250"), poolLiquidityUsd: "2.87" },
      swap: tenPercentOff,
      rules: ["low_liquidity", "stale_price", "stale_price", "price_deviation"],
    },
  ])("$name", ({ data, swap: made, rules }) => {
    const result = computeSwapCost(made ?? swap(), marketData(data), PARAMS);
    if (rules.length === 0) {
      expect(result.status).toBe("priced");
      return;
    }
    expect(result.status).toBe("unreliable_market_price");
    expect(result.status === "unreliable_market_price" && result.reasons.map((reason) => reason.rule)).toEqual(rules);
  });

  it("keeps every input of the failed rules on the row, and no cost", () => {
    const result = computeSwapCost(tenPercentOff, marketData({ ...bought("250"), poolLiquidityUsd: "2.87" }), PARAMS);
    expect(result).toMatchObject({
      status: "unreliable_market_price",
      fillPrice: "220",
      poolLiquidityUsd: "2.87",
      soldBenchmark: { price: "1", ageSeconds: 0 },
      boughtBenchmark: { price: "250", ageSeconds: 0 },
      reasons: [
        { rule: "low_liquidity", poolLiquidityUsd: "2.87", minPoolLiquidityUsd: "1000" },
        { rule: "price_deviation", benchmarkFillPrice: "250", maxPriceDeviationBps: 1000 },
      ],
    });
    expect(result).not.toHaveProperty("totalCost");
  });
});

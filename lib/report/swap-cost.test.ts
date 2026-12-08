import { describe, expect, it } from "vitest";
import { computeSwapCost, type PricedSwap } from "./swap-cost";
import { marketData, PARAMS, prevCandle, swap, TOKEN_A, TOKEN_B, USDC } from "./test-helpers";

function priced(result: ReturnType<typeof computeSwapCost>): PricedSwap {
  if (result.status !== "priced") {
    throw new Error("expected a priced swap");
  }
  return result;
}

describe("computeSwapCost", () => {
  it("prices a buy: USDC for a token", () => {
    const row = priced(computeSwapCost(swap(), marketData(), PARAMS));
    expect(row.fillPrice).toBe("200");
    expect(row.valueIn).toBe("100");
    expect(row.valueOut).toBe("99.75");
    expect(row.priceCost).toBe("0.25");
    expect(row.networkFee).toMatchObject({ status: "priced", usd: "0.00075" });
    expect(row.totalCost).toBe("0.25075");
    expect(row.costBps).toBe("25.075");
  });

  it("prices a sell: a token for USDC", () => {
    const sell = swap({ sold: { address: TOKEN_A, amount: "10" }, bought: { address: USDC, amount: "996" } });
    const data = marketData({ soldCandles: prevCandle("100"), boughtCandles: prevCandle("1") });
    const row = priced(computeSwapCost({ ...sell, networkFeeLamports: "10000" }, data, PARAMS));
    expect(row.fillPrice.startsWith("0.0100401606")).toBe(true);
    expect(row.valueIn).toBe("1000");
    expect(row.valueOut).toBe("996");
    expect(row.priceCost).toBe("4");
    expect(row.totalCost).toBe("4.0015");
    expect(row.costBps).toBe("40.015");
  });

  it("prices a token-to-token swap with a benchmark per side, and keeps the cost when the fee is unknown", () => {
    const hop = swap({
      sold: { address: TOKEN_A, amount: "2" },
      bought: { address: TOKEN_B, amount: "400" },
      networkFeeLamports: null,
    });
    const data = marketData({ soldCandles: prevCandle("50"), boughtCandles: prevCandle("0.2475") });
    const row = priced(computeSwapCost(hop, data, PARAMS));
    expect(row.fillPrice).toBe("0.005");
    expect(row.valueIn).toBe("100");
    expect(row.valueOut).toBe("99");
    expect(row.networkFee).toEqual({ status: "unavailable", reason: "unknown_lamports" });
    expect(row.totalCost).toBe("1");
    expect(row.costBps).toBe("100");
  });

  it("flags thin liquidity at exactly the threshold and not below it", () => {
    const atThreshold = priced(computeSwapCost(swap(), marketData({ poolLiquidityUsd: "10000" }), PARAMS));
    expect(atThreshold.thinLiquidity).toMatchObject({ flagged: true, tradeShare: "0.01" });
    const justBelow = priced(computeSwapCost(swap(), marketData({ poolLiquidityUsd: "10000.01" }), PARAMS));
    expect(justBelow.thinLiquidity.flagged).toBe(false);
    const unknown = priced(computeSwapCost(swap(), marketData({ poolLiquidityUsd: "0" }), PARAMS));
    expect(unknown.thinLiquidity).toMatchObject({ flagged: null, tradeShare: null });
  });

  it("never uses the executed USD prices as the benchmark", () => {
    const absurd = swap({ executedSoldPriceUsd: "999", executedBoughtPriceUsd: "0.0001" });
    const withCandles = priced(computeSwapCost(absurd, marketData(), PARAMS));
    expect(withCandles.valueIn).toBe("100");
    expect(withCandles.valueOut).toBe("99.75");

    const withoutCandles = computeSwapCost(absurd, marketData({ soldCandles: [], boughtCandles: [] }), PARAMS);
    expect(withoutCandles).toEqual({
      status: "no_market_price",
      swap: absurd,
      missing: ["sold_token", "bought_token"],
    });
  });

  it("keeps a swap with a missing SOL price and marks its fee as unavailable", () => {
    const row = priced(computeSwapCost(swap(), marketData({ solCandles: [] }), PARAMS));
    expect(row.networkFee).toEqual({ status: "unavailable", reason: "no_sol_price" });
    expect(row.totalCost).toBe(row.priceCost);
  });
});

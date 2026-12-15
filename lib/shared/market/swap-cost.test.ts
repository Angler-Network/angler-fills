import { describe, expect, it } from "vitest";
import { Money } from "../money";
import { computeSwapCost, type PricedSwap } from "./swap-cost";
import { flagThinLiquidity } from "./thin-liquidity";
import {
  candle,
  marketData,
  MINUTE,
  PARAMS,
  prevCandle,
  SOL_POOL,
  swap,
  TOKEN_A,
  TOKEN_B,
  USDC,
} from "@/tests/support/report-helpers";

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
    expect(flagThinLiquidity(new Money(100), "0", "0.01")).toMatchObject({ flagged: null, tradeShare: null });
    const unknown = priced(computeSwapCost(swap(), marketData({ poolLiquidityUsd: null }), PARAMS));
    expect(unknown.thinLiquidity).toEqual({
      flagged: null,
      tradeShare: null,
      poolLiquidityUsd: null,
      threshold: PARAMS.thinLiquidityTradeShare,
    });
  });

  it("keeps the sign when the fill beats the benchmark: a negative cost and negative bps", () => {
    const better = swap({ bought: { address: TOKEN_A, amount: "0.5" } });
    const row = priced(computeSwapCost(better, marketData({ boughtCandles: prevCandle("201") }), PARAMS));
    expect(row.valueOut).toBe("100.5");
    expect(row.priceCost).toBe("-0.5");
    expect(row.totalCost).toBe("-0.49925");
    expect(row.costBps).toBe("-49.925");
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

  it("reads the SOL price of the fee from the open of the swap's own minute when there is no earlier candle", () => {
    const solCandles = [candle(MINUTE, "160", "170")];
    const row = priced(computeSwapCost(swap(), marketData({ solCandles }), PARAMS));
    expect(row.networkFee).toEqual({
      status: "priced",
      lamports: "5000",
      solBenchmark: {
        price: "160",
        rule: "own_open",
        candleTimestamp: MINUTE,
        ageSeconds: null,
        low: "160",
        high: "160",
      },
      solPool: SOL_POOL,
      usd: "0.0008",
      parts: null,
    });
    expect(row.totalCost).toBe("0.2508");
  });

  it("prices the base and the priority fee at the SOL price of the whole fee, and the cost stays the same", () => {
    const parts = { baseLamports: "10000", priorityLamports: "4452" };
    const row = priced(
      computeSwapCost(swap({ networkFeeLamports: "14452", networkFeeParts: parts }), marketData(), PARAMS),
    );
    expect(row.networkFee).toMatchObject({
      status: "priced",
      usd: "0.0021678",
      parts: { ...parts, baseUsd: "0.0015", priorityUsd: "0.0006678" },
    });
    expect(row.totalCost).toBe("0.2521678");
  });

  it("gives no market price when the fee is known but no SOL candle is within the gap", () => {
    const result = computeSwapCost(swap(), marketData({ solCandles: [] }), PARAMS);
    expect(result).toEqual({ status: "no_market_price", swap: swap(), missing: ["sol"] });
  });

  it("lists every missing benchmark together", () => {
    const result = computeSwapCost(swap(), marketData({ soldCandles: [], boughtCandles: [], solCandles: [] }), PARAMS);
    expect(result).toMatchObject({ status: "no_market_price", missing: ["sold_token", "bought_token", "sol"] });
  });

  it("adds no fee for a later swap of the same transaction, shows its lamports and needs no SOL price", () => {
    const later = swap({ networkFeeCountedOnAnotherSwap: true });
    const row = priced(computeSwapCost(later, marketData({ solCandles: [] }), PARAMS));
    expect(row.networkFee).toEqual({ status: "counted_on_another_swap", lamports: "5000" });
    expect(row.totalCost).toBe(row.priceCost);
  });

  it("does not need a SOL price when the lamports are unknown", () => {
    const row = priced(computeSwapCost(swap({ networkFeeLamports: null }), marketData({ solCandles: [] }), PARAMS));
    expect(row.networkFee).toEqual({ status: "unavailable", reason: "unknown_lamports" });
    expect(row.totalCost).toBe(row.priceCost);
  });

  it.each(["0", "-1", "abc", ""])("returns invalid_amount instead of throwing for a sold amount of %j", (amount) => {
    const bad = swap({ sold: { address: USDC, amount } });
    expect(computeSwapCost(bad, marketData(), PARAMS)).toEqual({ status: "invalid_amount", swap: bad });
  });

  it("returns invalid_amount for a bought amount of zero, before it looks for any market price", () => {
    const bad = swap({ bought: { address: TOKEN_A, amount: "0" } });
    expect(computeSwapCost(bad, marketData({ soldCandles: [] }), PARAMS)).toEqual({
      status: "invalid_amount",
      swap: bad,
    });
  });

  it("does not price a swap of a token whose multiplier was not read, whatever its market price is", () => {
    const unread = {
      ...swap(),
      scaledUi: [
        { mint: TOKEN_A, unit: "not_read" as const },
        { mint: TOKEN_B, unit: "already_ui" as const, multiplier: "1.0028", readAt: "x", basis: "in_force" as const },
      ],
    };
    expect(computeSwapCost(unread, marketData(), PARAMS)).toEqual({
      status: "multiplier_not_read",
      swap: unread,
      mints: [TOKEN_A],
    });
  });
});

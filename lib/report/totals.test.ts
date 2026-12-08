import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { minuteStart } from "./market-price";
import { computeSwapCost, type SwapCost } from "./swap-cost";
import { computeTotals } from "./totals";
import { candle, marketData, PARAMS, swap, TOKEN_A, TOKEN_B, USDC } from "./test-helpers";

const QUOTE_ASSETS = new Set([USDC]);

// Sells 1 USDC worth and receives `received` of a token priced at 1 USD, so price_cost is 1 - received.
function row(timestamp: number, dex: string, token: string, received: string, lamports: string | null): SwapCost {
  const previous = [candle(minuteStart(timestamp) - 60, "1", "1")];
  const solPrevious = [candle(minuteStart(timestamp) - 60, "150", "150")];
  return computeSwapCost(
    swap({
      timestamp,
      dex,
      sold: { address: USDC, amount: "1" },
      bought: { address: token, amount: received },
      networkFeeLamports: lamports,
    }),
    marketData({ soldCandles: previous, boughtCandles: previous, solCandles: solPrevious }),
    PARAMS,
  );
}

const unix = (...parts: [number, number, number, number, number, number]) => Date.UTC(...parts) / 1000;

describe("computeTotals", () => {
  const rows: SwapCost[] = [
    row(unix(2026, 11, 8, 12, 0, 30), "orca", TOKEN_A, "0.9", null),
    row(unix(2026, 11, 8, 23, 59, 59), "orca", TOKEN_A, "0.8", "5000"),
    row(unix(2026, 11, 9, 0, 0, 0), "raydium", TOKEN_B, "0.999999999999999999", null),
    computeSwapCost(swap(), marketData({ soldCandles: [] }), PARAMS),
  ];
  const totals = computeTotals(rows, { quoteAssets: QUOTE_ASSETS, excludedAnomalous: 2 });

  it("sums the rows to the last digit, with none of the float error of 0.1 + 0.2", () => {
    expect(totals.overall.priceCost).toBe("0.300000000000000001");
    expect(totals.overall.networkFee).toBe("0.00075");
    expect(totals.overall.totalCost).toBe("0.300750000000000001");
    expect(totals.overall.valueIn).toBe("3");

    const priced = rows.flatMap((result) => (result.status === "priced" ? [result] : []));
    const sumOfRows = priced.reduce((sum, result) => sum.plus(result.totalCost), new Decimal(0));
    expect(totals.overall.totalCost).toBe(sumOfRows.toFixed());
    for (const group of [totals.byToken, totals.byVenue, totals.byDay]) {
      const sumOfGroups = group.reduce((sum, item) => sum.plus(item.totalCost), new Decimal(0));
      expect(sumOfGroups.toFixed()).toBe(totals.overall.totalCost);
    }
  });

  it("groups by the non-quote token, by venue and by UTC day", () => {
    expect(totals.byToken.map((item) => [item.key, item.swaps])).toEqual([
      [TOKEN_A, 2],
      [TOKEN_B, 1],
    ]);
    expect(totals.byVenue.map((item) => [item.key, item.totalCost])).toEqual([
      ["orca", "0.30075"],
      ["raydium", "0.000000000000000001"],
    ]);
    expect(totals.byDay.map((item) => [item.key, item.swaps])).toEqual([
      ["2026-12-08", 2],
      ["2026-12-09", 1],
    ]);
  });

  it("counts what it left out", () => {
    expect(totals.overall.swaps).toBe(3);
    expect(totals.swapsWithoutMarketPrice).toBe(1);
    expect(totals.swapsWithoutNetworkFee).toBe(2);
    expect(totals.excludedAnomalous).toBe(2);
  });
});

import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { minuteStart } from "../../shared/market/market-price";
import { computeSwapCost, type SwapCost } from "../../shared/market/swap-cost";
import {
  afterIdle,
  candle,
  marketData,
  MINUTE,
  PARAMS,
  swap,
  TOKEN_A,
  TOKEN_B,
  USDC,
} from "@/tests/support/report-helpers";
import { computeTotals, tokenOf } from "./totals";

const TOKEN_C = "TokenC11111111111111111111111111111111111111";
const WSOL = "So11111111111111111111111111111111111111112";
const QUOTE_ASSETS = new Set([USDC, WSOL]);
// The fills below are far from the market on purpose, to give round sums. They are not the subject of these tests.
const WIDE = { ...PARAMS, maxPriceDeviationBps: 100_000 };

type Leg = { address: string; amount: string };

// Every token is worth 1 USD and SOL 150, so price_cost is sold amount minus bought amount.
function row(timestamp: number, dex: string, sold: Leg, bought: Leg, lamports: string | null): SwapCost {
  const previous = [candle(minuteStart(timestamp) - 60, "1", "1")];
  const solPrevious = [candle(minuteStart(timestamp) - 60, "150", "150")];
  return computeSwapCost(
    swap({ timestamp, dex, sold, bought, networkFeeLamports: lamports }),
    marketData({ soldCandles: previous, boughtCandles: previous, solCandles: solPrevious }),
    WIDE,
  );
}

const unix = (...parts: [number, number, number, number, number, number]) => Date.UTC(...parts) / 1000;

describe("computeTotals", () => {
  // The rows are in the opposite order of every sort: the highest cost of a token and of a venue comes last,
  // and the days run backwards. Without the sorts the assertions below fail.
  const rows: SwapCost[] = [
    // buy, day 9
    row(
      unix(2026, 11, 9, 0, 0, 0),
      "raydium",
      { address: USDC, amount: "1" },
      { address: TOKEN_B, amount: "0.999999999999999999" },
      null,
    ),
    // token to token, neither side is a quote asset: counted under the bought token. The fill beats the benchmark.
    row(
      unix(2026, 11, 9, 1, 0, 0),
      "raydium",
      { address: TOKEN_A, amount: "1" },
      { address: TOKEN_B, amount: "1.01" },
      null,
    ),
    // buys, day 8
    row(
      unix(2026, 11, 8, 12, 0, 30),
      "orca",
      { address: USDC, amount: "1" },
      { address: TOKEN_A, amount: "0.9" },
      null,
    ),
    row(
      unix(2026, 11, 8, 23, 59, 59),
      "orca",
      { address: USDC, amount: "1" },
      { address: TOKEN_A, amount: "0.8" },
      "5000",
    ),
    // sell, day 7: counted under the sold token
    row(
      unix(2026, 11, 7, 23, 0, 0),
      "meteora",
      { address: TOKEN_C, amount: "2" },
      { address: USDC, amount: "1.5" },
      "10000",
    ),
    computeSwapCost(swap(), marketData({ soldCandles: [] }), WIDE),
    // An old price: counted, with its fee, and in no sum.
    computeSwapCost(swap(), marketData(afterIdle(20)), WIDE),
    computeSwapCost(swap({ bought: { address: TOKEN_A, amount: "0" } }), marketData(), WIDE),
  ];
  const totals = computeTotals(rows, { quoteAssets: QUOTE_ASSETS, excludedAnomalous: 2 });

  it("sums the rows to the last digit, with none of the float error of 0.1 + 0.2", () => {
    expect(totals.overall.priceCost).toBe("0.790000000000000001");
    expect(totals.overall.networkFee).toBe("0.00225");
    expect(totals.overall.totalCost).toBe("0.792250000000000001");
    expect(totals.overall.valueIn).toBe("6");

    const priced = rows.flatMap((result) => (result.status === "priced" ? [result] : []));
    const sumOfRows = priced.reduce((sum, result) => sum.plus(result.totalCost), new Decimal(0));
    expect(totals.overall.totalCost).toBe(sumOfRows.toFixed());
    for (const group of [totals.byToken, totals.byVenue, totals.byDay, totals.byPool]) {
      const sumOfGroups = group.reduce((sum, item) => sum.plus(item.totalCost), new Decimal(0));
      expect(sumOfGroups.toFixed()).toBe(totals.overall.totalCost);
    }
  });

  it("splits the overall network fee into base and priority, and keeps a fee without signatures apart", () => {
    const split = computeSwapCost(
      swap({
        txSignature: "sig-split",
        networkFeeLamports: "14452",
        networkFeeParts: { baseLamports: "10000", priorityLamports: "4452" },
      }),
      marketData(),
      WIDE,
    );
    const unsplit = computeSwapCost(swap({ txSignature: "sig-unsplit" }), marketData(), WIDE);
    const sums = computeTotals([split, unsplit], { quoteAssets: QUOTE_ASSETS, excludedAnomalous: 0 });
    expect(sums.networkFeeParts).toEqual({ base: "0.0015", priority: "0.0006678", unsplit: "0.00075" });
    expect(sums.overall.networkFee).toBe("0.0029178");
    expect(totals.networkFeeParts).toEqual({ base: "0", priority: "0", unsplit: "0.00225" });
  });

  it("groups by token, sold side for a sell, highest cost first", () => {
    expect(totals.byToken.map((item) => [item.key, item.swaps, item.totalCost])).toEqual([
      [TOKEN_C, 1, "0.5015"],
      [TOKEN_A, 2, "0.30075"],
      [TOKEN_B, 2, "-0.009999999999999999"],
    ]);
  });

  it("groups by pool and token, dearest cost rate first, with the pool's liquidity", () => {
    expect(totals.byPool.map((item) => [item.key, item.token, item.dex, item.swaps, item.costBps])).toEqual([
      ["pool-1", TOKEN_C, "meteora", 1, "2507.5"],
      ["pool-1", TOKEN_A, "orca", 2, "1503.75"],
      ["pool-1", TOKEN_B, "raydium", 2, "-49.999999999999995"],
    ]);
    expect(totals.byPool.map((item) => item.poolLiquidityUsd)).toEqual(["1000000", "1000000", "1000000"]);
  });

  it("groups by venue, highest cost first, and keeps the sign of a cost below zero", () => {
    expect(totals.byVenue.map((item) => [item.key, item.totalCost, item.costBps])).toEqual([
      ["meteora", "0.5015", "2507.5"],
      ["orca", "0.30075", "1503.75"],
      ["raydium", "-0.009999999999999999", "-49.999999999999995"],
    ]);
  });

  it("groups by UTC day, oldest first", () => {
    expect(totals.byDay.map((item) => [item.key, item.swaps])).toEqual([
      ["2026-12-07", 1],
      ["2026-12-08", 2],
      ["2026-12-09", 2],
    ]);
  });

  it("counts what it left out", () => {
    expect(totals.overall.swaps).toBe(5);
    expect(totals.swapsWithoutMarketPrice).toBe(1);
    expect(totals.swapsWithUnreliableMarketPrice).toBe(1);
    expect(totals.unreliableNetworkFee).toBe("0.00075");
    expect(totals.unreliableTotalCost).toBe("0.25075");
    expect(totals.swapsWithInvalidAmount).toBe(1);
    expect(totals.swapsWithoutNetworkFee).toBe(3);
    expect(totals.excludedAnomalous).toBe(2);
  });
});

describe("a fill far from the market price", () => {
  // The pool moved inside the minute: 100 USDC for 0.5 token that the previous close prices at 400 (value_out 200).
  // The fill is 5000 bps from that market price, in a deep pool, with a fresh price.
  const fair = computeSwapCost(swap({ txSignature: "fair" }), marketData(), PARAMS);
  const far = computeSwapCost(
    swap({ txSignature: "far" }),
    marketData({ boughtCandles: [candle(MINUTE - 60, "400", "400")] }),
    PARAMS,
  );
  const totals = computeTotals([fair, far], { quoteAssets: QUOTE_ASSETS, excludedAnomalous: 0 });

  it("stays out of the total, the by-token line and the ranking, and is counted with its cost", () => {
    expect(far.status).toBe("unreliable_market_price");
    expect(totals.overall.swaps).toBe(1);
    expect(totals.overall.totalCost).toBe("0.25075");
    expect(totals.byToken.map((item) => [item.key, item.swaps])).toEqual([[TOKEN_A, 1]]);
    expect(totals.swapsWithUnreliableMarketPrice).toBe(1);
    expect(totals.unreliableTotalCost).toBe("-99.99925");
  });
});

describe("tokenOf", () => {
  const pair = (sold: string, bought: string) =>
    swap({ sold: { address: sold, amount: "1" }, bought: { address: bought, amount: "1" } });

  it("takes the non-quote side of a buy and of a sell", () => {
    expect(tokenOf(pair(USDC, TOKEN_A), QUOTE_ASSETS)).toBe(TOKEN_A);
    expect(tokenOf(pair(TOKEN_A, USDC), QUOTE_ASSETS)).toBe(TOKEN_A);
  });

  it("takes the bought side when both or neither side is a quote asset", () => {
    expect(tokenOf(pair(USDC, WSOL), QUOTE_ASSETS)).toBe(WSOL);
    expect(tokenOf(pair(WSOL, USDC), QUOTE_ASSETS)).toBe(USDC);
    expect(tokenOf(pair(TOKEN_A, TOKEN_B), QUOTE_ASSETS)).toBe(TOKEN_B);
  });
});

describe("computeTotals with swaps whose multiplier was not read", () => {
  it("counts them and their mints, and leaves them out of every total", () => {
    const priced = row(
      unix(2026, 11, 8, 10, 0, 0),
      "orca",
      { address: USDC, amount: "100" },
      { address: TOKEN_A, amount: "99" },
      "5000",
    );
    const unread = (txSignature: string, mints: string[]): SwapCost => ({
      status: "multiplier_not_read",
      swap: swap({ txSignature, dex: "raydium" }),
      mints,
    });
    const totals = computeTotals([priced, unread("a", [TOKEN_B]), unread("b", [TOKEN_B]), unread("c", [TOKEN_C])], {
      quoteAssets: QUOTE_ASSETS,
      excludedAnomalous: 0,
    });
    expect(totals).toMatchObject({ swapsMultiplierNotRead: 3, mintsMultiplierNotRead: 2 });
    expect(totals.overall.swaps).toBe(1);
    expect(totals.byToken.map((item) => item.key)).toEqual([TOKEN_A]);
    expect(totals.byVenue.map((item) => item.key)).toEqual(["orca"]);
    expect(totals.byDay.map((item) => item.swaps)).toEqual([1]);
  });
});

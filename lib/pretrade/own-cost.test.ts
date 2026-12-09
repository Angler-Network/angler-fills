import { describe, expect, it } from "vitest";
import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { hasReport, ownCostFromReport, ownTokenCost } from "./own-cost";

const totals = {
  valueIn: "100",
  priceCost: "0.5",
  networkFee: "0.01",
  totalCost: "0.51",
  costBps: "51",
  assumedUnitSwaps: 0,
  assumedUnitBound: "0",
};

describe("ownTokenCost", () => {
  it("takes the cost and swap count of the token's own totals", () => {
    const byToken = [
      { key: "other", swaps: 9, ...totals, costBps: "7" },
      { key: "mint", swaps: 3, ...totals },
    ];
    expect(ownTokenCost(byToken, "mint")).toEqual({ costBps: "51", swaps: 3 });
  });

  it("is null for a token the wallet never swapped", () => {
    expect(ownTokenCost([{ key: "other", swaps: 1, ...totals }], "mint")).toBeNull();
    expect(ownTokenCost([], "mint")).toBeNull();
  });
});

describe("ownCostFromReport", () => {
  const USDC = "usdc-mint";
  const quoteAssets = new Set([USDC]);
  const swapOf = (sold: string, bought: string) => ({
    txSignature: "sig",
    poolAddress: "pool",
    dex: "orca",
    timestamp: 1,
    sold: { address: sold, amount: "1" },
    bought: { address: bought, amount: "1" },
    executedSoldPriceUsd: null,
    executedBoughtPriceUsd: null,
    networkFeeLamports: null,
  });
  const noPrice = (sold: string, bought: string) =>
    ({ status: "no_market_price", swap: swapOf(sold, bought), missing: ["sold_token"] }) as const;
  const report = (byToken: Parameters<typeof ownTokenCost>[0], rows: WalletReport["rows"] = []) => ({
    dataAsOf: "2026-12-08T13:06:35.188Z",
    mode: "demo" as const,
    window: { from: "2026-11-09T13:06", to: "2026-12-08T13:06" },
    rows,
    totals: { byToken },
  });
  const read = { readAt: "2026-12-08T13:06:35.188Z", mode: "demo" };

  it("has the average, and when the report was read", () => {
    expect(ownCostFromReport(report([{ key: "mint", swaps: 3, ...totals }]), "mint", quoteAssets)).toEqual({
      status: "ready",
      own: { costBps: "51", swaps: 3 },
      read,
    });
  });

  it("says there is no swap of the token, and for which span, so the reader knows the report ran", () => {
    expect(ownCostFromReport(report([{ key: "other", swaps: 1, ...totals }]), "mint", quoteAssets)).toEqual({
      status: "none",
      window: { from: "2026-11-09T13:06", to: "2026-12-08T13:06" },
      unpriced: 0,
      read,
    });
  });

  it("counts the token's swaps the report could not price, by the report's own rule for the token of a swap", () => {
    const rows = [
      noPrice(USDC, "mint"),
      noPrice("mint", USDC),
      { status: "invalid_amount", swap: swapOf(USDC, "mint") } as const,
      noPrice(USDC, "other"),
    ];
    expect(ownCostFromReport(report([], rows), "mint", quoteAssets)).toMatchObject({ status: "none", unpriced: 3 });
  });
});

describe("hasReport", () => {
  it.each([
    ["any wallet in live mode", { demo: false }, "walletA", true],
    ["the demo wallet in demo mode", { demo: true, wallet: "walletA" }, "walletA", true],
    ["another wallet in demo mode: its report can only fail", { demo: true, wallet: "walletA" }, "walletB", false],
    ["any wallet in demo mode with no recorded wallet", { demo: true, wallet: null }, "walletA", false],
  ] as const)("says %s", (_name, scope, wallet, expected) => {
    expect(hasReport(scope, wallet)).toBe(expected);
  });
});

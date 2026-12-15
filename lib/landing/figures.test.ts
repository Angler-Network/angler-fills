import { describe, expect, it } from "vitest";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { auditOf, findingOf, poolShareOf, signedMoveOf } from "./figures";

const PROVENANCE = {
  source: "s",
  endpoint: "e",
  readAt: "2026-12-08T13:06:35.000Z",
  mode: "live",
  cacheSeconds: 60,
} as const;

function trade(status: string, grossReturn: string, totalBps: string) {
  return { status, grossReturn, realisedCost: { totalBps } };
}

const response = (trades: unknown[]) =>
  ({
    token: { symbol: "JUP" },
    news: { coveredFrom: "2026-06-14T00:00:00.000Z", to: "2026-12-11T00:00:00.000Z" },
    provenance: PROVENANCE,
    newsProvenance: PROVENANCE,
    quoteCheck: { quote: { status: "read", quoteProvenance: { readAt: "2026-12-13T13:47:00.000Z" } } },
    result: {
      trades,
      edge: {
        verdict: trades.some((t) => (t as { status: string }).status === "blocked_no_edge") ? "no_edge" : "edge",
      },
    },
  }) as unknown as BacktestResponse;

const RULE = { holdingMinutes: 60, sizeUsd: "1000" };

describe("findingOf", () => {
  it("is the median move and the median cost of the priced trades, in bps, and counts only those", () => {
    const finding = findingOf(
      response([
        trade("taken", "0.0040", "30"),
        trade("blocked_by_cost", "-0.0010", "90"),
        trade("taken", "0.0100", "20"),
        trade("no_price", "0", "0"),
        trade("skipped_late", "0", "0"),
      ]),
      RULE,
    );
    expect(finding).toMatchObject({
      symbol: "JUP",
      medianMoveBps: "40",
      medianCostBps: "30",
      n: 3,
      holdingMinutes: 60,
      costQuotedAt: "2026-12-13T13:47:00.000Z",
    });
  });

  it("averages the two middle values of an even sample", () => {
    const finding = findingOf(response([trade("taken", "0.0010", "10"), trade("taken", "0.0030", "30")]), RULE);
    expect(finding).toMatchObject({ medianMoveBps: "20", medianCostBps: "20", n: 2 });
  });

  it("counts the trades the edge check blocked in the sample, and carries its verdict", () => {
    const finding = findingOf(
      response([trade("blocked_no_edge", "0.0002", "96"), trade("blocked_no_edge", "0.0001", "97")]),
      RULE,
    );
    expect(finding).toMatchObject({ n: 2, edgeVerdict: "no_edge" });
  });

  it("is null when no trade has both prices", () => {
    expect(findingOf(response([trade("no_price", "0", "0")]), RULE)).toBeNull();
  });
});

describe("poolShareOf", () => {
  const args = {
    sizeSol: "1",
    solPriceUsd: "60",
    poolName: "JUP / SOL",
    reserveInUsd: "1500000",
    provenance: PROVENANCE,
  };

  it("is the trade value over the pool liquidity, in bps", () => {
    expect(poolShareOf(args)).toMatchObject({ shareBps: "0.4", poolLiquidityUsd: "1500000" });
  });

  it.each([
    ["no SOL price", { solPriceUsd: null }],
    ["no pool liquidity", { reserveInUsd: null }],
  ])("is null with %s", (_name, missing) => {
    expect(poolShareOf({ ...args, ...missing })).toBeNull();
  });
});

describe("auditOf", () => {
  const report = (swaps: number) =>
    ({
      window: { from: "2026-11-09T12:00", to: "2026-12-08T12:00" },
      dataAsOf: "2026-12-08T13:06:00.000Z",
      provenance: { coingecko: PROVENANCE },
      totals: { overall: { swaps, totalCost: "151.05", costBps: "79.6" } },
    }) as unknown as WalletReport;

  it("is what the wallet paid over the days the window covers", () => {
    expect(auditOf(report(30), "Memecoin seller")).toMatchObject({
      name: "Memecoin seller",
      totalCostUsd: "151.05",
      costBps: "79.6",
      swaps: 30,
      days: 29,
      readAt: "2026-12-08T13:06:00.000Z",
    });
  });

  it("is null for a wallet with no priced swap", () => {
    expect(auditOf(report(0))).toBeNull();
  });
});

describe("signedMoveOf", () => {
  it.each([
    ["1.9", { percent: "+0.02%", basis: "+1.9 bps" }],
    ["-14.25", { percent: "−0.14%", basis: "−14.3 bps" }],
    ["-20.3", { percent: "−0.20%", basis: "−20.3 bps" }],
    ["0.2", { percent: "0.00%", basis: "+0.2 bps" }],
    ["-0.04", { percent: "0.00%", basis: "0 bps" }],
    ["0", { percent: "0.00%", basis: "0 bps" }],
  ])("splits %s bps into the percent and the bps with its unit", (bps, expected) => {
    expect(signedMoveOf(bps)).toEqual(expected);
  });
});

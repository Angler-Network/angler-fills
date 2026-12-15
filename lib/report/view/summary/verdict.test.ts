import { describe, expect, it } from "vitest";
import type { WalletReport } from "../../schema/report-schema";
import { poolSentence, verdictBasis, verdictHeadline, worstSwapSentence } from "./verdict";
import { mostExpensiveRow, sortRows } from "../swaps/sort-rows";
import { sampleReport } from "@/tests/support/report-sample";

type Pool = WalletReport["totals"]["byPool"][number];

const TOKEN = "TokenA11111111111111111111111111111111111111";
const OTHER = "TokenB11111111111111111111111111111111111111";
const SYMBOLS = { [TOKEN]: "AAA" };

function pool(key: string, token: string, dex: string, swaps: number, costBps: string, totalCost: string): Pool {
  return {
    key,
    token,
    pairedWith: OTHER,
    dex,
    swaps,
    costBps,
    totalCost,
    valueIn: "1000",
    priceCost: totalCost,
    networkFee: "0",
    assumedUnitSwaps: 0,
    assumedUnitBound: "0",
    poolLiquidityUsd: "470000",
  };
}

describe("poolSentence", () => {
  it("sets the dearest pool of the token that cost most against its cheapest, with the figures of the block", () => {
    const pools = [
      pool("Meteora222222222222222222222222222222222222", TOKEN, "meteora", 2, "180", "0.36"),
      pool("Meteora111111111111111111111111111111111111", TOKEN, "meteora", 9, "123", "1.1"),
      pool("Pump11111111111111111111111111111111111111", TOKEN, "pumpswap", 14, "86", "1.2"),
      pool("Pump22222222222222222222222222222222222222", OTHER, "pumpswap", 1, "500", "0.5"),
    ];
    expect(poolSentence(pools, SYMBOLS)).toBe(
      "AAA Toke…1111 cost 1.80% (180 bps) on meteora (2 swaps) against 0.86% (86 bps) on pumpswap (14 swaps).",
    );
  });

  it("names the pools by address when the dearest and the cheapest are of one venue", () => {
    const pools = [
      pool("Meteora222222222222222222222222222222222222", TOKEN, "meteora", 2, "180", "0.36"),
      pool("Meteora111111111111111111111111111111111111", TOKEN, "meteora", 1, "123", "0.12"),
    ];
    expect(poolSentence(pools, {})).toContain(
      "on meteora Mete…2222 (2 swaps) against 1.23% (123 bps) on meteora Mete…1111 (1 swap)",
    );
  });

  it("says there is nothing to compare for a wallet with one pool, and for tokens that each have one", () => {
    const only = pool("Pump11111111111111111111111111111111111111", TOKEN, "pumpswap", 5, "86", "0.5");
    expect(poolSentence([only], SYMBOLS)).toBe(
      "Every priced swap went through one pool, pumpswap Pump…1111, so there is no other pool to compare it with.",
    );
    const second = pool("Orca111111111111111111111111111111111111111", OTHER, "orca", 3, "40", "0.1");
    expect(poolSentence([only, second], SYMBOLS)).toBe(
      "No token was swapped in more than one pool, so the pools cannot be compared.",
    );
    expect(poolSentence([], SYMBOLS)).toBe(
      "No token was swapped in more than one pool, so the pools cannot be compared.",
    );
  });
});

describe("the verdict figures of a report", () => {
  const report = sampleReport();

  it("states the total, its rate over the sold worth, and how many swaps stand behind it", () => {
    expect(verdictHeadline(report.totals.overall)).toMatch(/^This wallet paid \$\d/);
    expect(verdictBasis(report)).toMatch(
      /^\d+\.\d{2}% \(.* bps\) of \$[\d,.]+ traded in 29 days · 7 swaps, 5 with a market price$/,
    );
  });

  it("says a gain as a gain, and an unpriced wallet as unpriced", () => {
    const { overall } = report.totals;
    expect(verdictHeadline({ ...overall, totalCost: "-3.5" })).toBe("This wallet beat the market price by $3.50");
    expect(verdictHeadline({ ...overall, swaps: 0 })).toBe("No swap of this wallet could be priced");
  });

  it("names the costliest swap with its figures, and none when no swap cost money", () => {
    const worst = mostExpensiveRow(sortRows(report.rows));
    expect(worstSwapSentence(worst)).toMatch(
      /^The most expensive swap cost \$[\d,.]+, .* of \$[\d,.]+, on raydium at 7 Dec 2026, 12:00 UTC\.$/,
    );
    expect(worstSwapSentence(null)).toBeNull();
  });
});

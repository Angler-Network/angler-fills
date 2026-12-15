import { describe, expect, it } from "vitest";
import { runBacktest } from "./backtest";
import { at, closeTo, COST_TOTAL_BPS, input, minuteCandles, news, RULE } from "@/tests/support/headline-helpers";

describe("runBacktest edge check", () => {
  // Ten headlines a minute apart, each followed by a price move of `move` over the 10 minute hold; the round trip costs 20.02 bps.
  const headlines = Array.from({ length: 10 }, (_, index) => news(`n${index}`, at(index * 15 + 1)));
  const rise = (move: number) =>
    minuteCandles(
      200,
      Object.fromEntries(
        headlines.flatMap((_, index) => [
          [index * 15 + 1, "1"],
          [index * 15 + 11, String(1 + move)],
        ]),
      ),
    );
  const run = (move: number, count = 10, side: "buy" | "sell" = "buy") =>
    runBacktest(input({ candles: rise(move), news: headlines.slice(0, count), rule: { ...RULE, side } }));

  it.each([
    ["a median move below the cost blocks every priced trade", 0.001, 10, "buy", "no_edge", "blocked_no_edge"],
    ["a median move above the cost trades", 0.01, 10, "buy", "edge", "taken"],
    ["a price that falls blocks a buy and trades a sell", -0.01, 10, "buy", "no_edge", "blocked_no_edge"],
    ["a price that falls trades a sell", -0.01, 10, "sell", "edge", "taken"],
    ["fewer headlines than the minimum leave the check out", 0.001, 9, "buy", "not_checked", "taken"],
  ] as const)("%s", (_name, move, count, side, verdict, status) => {
    const result = run(move, count, side);
    expect(result.edge.verdict).toBe(verdict);
    expect(new Set(result.trades.map((trade) => trade.status))).toEqual(new Set([status]));
  });

  it("reads the median in bps with its sample and holds it against the round-trip estimate", () => {
    expect(run(0.001).edge).toMatchObject({ n: 10, minSample: 10, medianMoveBps: "10", holdingMinutes: 10 });
    expect(closeTo(run(0.001).edge.costBps, COST_TOTAL_BPS)).toBe(true);
    expect(run(0.001).totals).toMatchObject({ taken: 0, blockedNoEdge: 10, netPnlUsd: "0" });
  });
});

import { describe, expect, it } from "vitest";
import { at, minuteCandles } from "@/tests/support/headline-helpers";
import type { TradeResult } from "../types";
import { tradeCharts } from "./trade-chart";

const trade = (newsId: string, ingestedAt: number, entryAt: number, exitAt: number | null): TradeResult =>
  ({
    status: exitAt === null ? "no_price" : "taken",
    newsId,
    ingestedAt,
    importanceScore: 50,
    ...(exitAt === null ? { missing: "exit" } : { exit: { candleTime: exitAt, price: "1" } }),
    entry: { candleTime: entryAt, price: "1" },
  }) as TradeResult;

const args = { candles: minuteCandles(120), holdingMinutes: 10, marginMinutes: 5, maxCharts: 2 };

describe("tradeCharts", () => {
  it("cuts the candles from the margin before the ingest time to the margin after the exit", () => {
    const charts = tradeCharts({ ...args, trades: [trade("a", at(30), at(31), at(41))] });
    const times = (charts["a"] ?? []).map(([time]) => time);
    expect(times[0]).toBe(at(25));
    expect(times.at(-1)).toBe(at(46));
  });

  it("ends the window the holding time after the entry when the exit has no price", () => {
    const charts = tradeCharts({ ...args, trades: [trade("a", at(30), at(31), null)] });
    expect((charts["a"] ?? []).at(-1)?.[0]).toBe(at(46));
  });

  it("charts the newest trades only, and no trade without an entry price", () => {
    const noEntry = {
      status: "no_price",
      newsId: "n",
      ingestedAt: at(90),
      importanceScore: 50,
      missing: "entry",
      entry: null,
    } as TradeResult;
    const charts = tradeCharts({
      ...args,
      trades: [
        trade("old", at(10), at(11), at(21)),
        trade("mid", at(30), at(31), at(41)),
        trade("new", at(50), at(51), at(61)),
        noEntry,
      ],
    });
    expect(Object.keys(charts).sort()).toEqual(["mid", "new"]);
  });
});

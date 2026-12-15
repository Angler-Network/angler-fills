import { describe, expect, it } from "vitest";
import { backtestResponseSchema } from "@/lib/headline/schema/api";
import { JUP } from "./support/addresses";
import { EXAMPLE, useDemoEnv } from "./support/env";
import { installUpstreams } from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";

const PATH = "/api/headline/backtest";
const EVERY_ITEM = {
  token: JUP,
  minImportance: EXAMPLE["HEADLINE_DEFAULT_MIN_IMPORTANCE"] ?? "",
  sizeUsd: "1000",
  holdingMinutes: "60",
  maxCostBps: "150",
};

/** Runs the route with the environment the test set. */
async function backtest() {
  installUpstreams({});
  const answer = await answerOf(await (await loadRoute("headline/backtest")).GET(getRequest(PATH, EVERY_ITEM)));
  return backtestResponseSchema.parse(answer.body);
}

describe("GET /api/headline/backtest, the data of an opened row", () => {
  it("sends the candles and the timeline of the newest trades only, and sums the timelines of every trade", async () => {
    const cap = 5;
    useDemoEnv();
    const full = await backtest();
    useDemoEnv({ HEADLINE_MAX_TRADE_CHARTS: String(cap) });
    const capped = await backtest();

    expect(Object.keys(full.timelines).length).toBeGreaterThan(cap);
    const newest = full.result.trades
      .filter((trade) => trade.newsId in full.tradeCharts)
      .sort((a, b) => b.ingestedAt - a.ingestedAt)
      .slice(0, cap)
      .map((trade) => trade.newsId);
    expect(Object.keys(capped.tradeCharts).sort()).toEqual([...newest].sort());
    for (const newsId of Object.keys(capped.timelines)) {
      expect(capped.tradeCharts, `chart of ${newsId}`).toHaveProperty(newsId);
      expect(capped.timelines[newsId]).toEqual(full.timelines[newsId]);
    }
    expect(capped.timelineSummary).toEqual(full.timelineSummary);
    expect(capped.result).toEqual(full.result);
  });
});

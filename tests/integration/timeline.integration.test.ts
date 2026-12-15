import Decimal from "decimal.js";
import { roundDecimals } from "@/lib/api/round-decimals";
import { describe, expect, it } from "vitest";
import { backtestResponseSchema } from "@/lib/headline/schema/api";
import { JUP } from "./support/addresses";
import { useDemoEnv } from "./support/env";
import { installUpstreams } from "./support/fake-upstream";
import { recordedCandles } from "./support/recorded";
import { answerOf, getRequest, loadRoute } from "./support/routes";

const RULE = { token: JUP, minImportance: "20", sizeUsd: "1000", holdingMinutes: "60", maxCostBps: "100" };
const MINUTE = 60;

// The recorded JUP backtest, redone from the recorded candles alone: every price of a timeline is a close the page can show.
describe("the timeline of a backtest trade", () => {
  it("prices each moment at a recorded close and gives a move that the two closes recompute", async () => {
    useDemoEnv();
    installUpstreams({});
    const route = await loadRoute("headline/backtest");
    const response = backtestResponseSchema.parse(
      (await answerOf(await route.GET(getRequest("/api/headline/backtest", RULE)))).body,
    );
    const closes = new Map(recordedCandles().map(({ time, close }) => [time, close]));
    const timelines = Object.entries(response.timelines);
    expect(timelines.length).toBeGreaterThan(0);

    for (const [newsId, steps] of timelines) {
      const article = response.articles[newsId];
      const [published, received, entry] = steps;
      expect(published?.at).toBe(new Date(Date.parse(article?.publishedAt ?? "")).toISOString());
      expect(received?.at).toBe(new Date(Date.parse(article?.ingestedAt ?? "")).toISOString());
      const trade = response.result.trades.find((item) => item.newsId === newsId);
      if (trade === undefined || !("exit" in trade)) throw new Error(`no priced trade for ${newsId}`);
      expect(entry?.price?.price).toBe(trade.entry.price);

      for (const step of steps) {
        if (step.price?.rule !== "prev_close" || step.at === null) continue;
        const minute = Math.floor(Date.parse(step.at) / 1000 / MINUTE) * MINUTE;
        expect(step.price.price).toBe(roundDecimals(closes.get(minute - MINUTE)));
      }
      if (published?.price == null) continue;
      for (const step of steps) {
        if (step.price === null || step.moveBps === null) continue;
        const move = new Decimal(step.price.price).div(published.price.price).minus(1).times(10_000);
        expect(step.moveBps).toBe(move.toDecimalPlaces(2).toString());
      }
    }
  });
});

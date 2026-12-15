import { describe, expect, it } from "vitest";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import {
  BACKTEST_FAILED,
  coinMatchText,
  newestPricedNews,
  NOTHING_PRICED,
  SELL_NOT_REPLAYED,
  stepReplay,
} from "./replay-chain";

const article = (ingestedAt: string) => ({
  title: "Jupiter ships a new perps engine",
  url: null,
  importanceScore: 60,
  publishedAt: "2026-12-01T09:59:00.000Z",
  ingestedAt,
});

type Trade = { newsId: string; status: string };

function backtest(trades: Trade[], ingested: Record<string, string>) {
  return {
    articles: Object.fromEntries(Object.entries(ingested).map(([id, at]) => [id, article(at)])),
    result: { trades },
  } as unknown as Pick<BacktestResponse, "result" | "articles">;
}

const DAY_1 = "2026-12-01T10:00:05.000Z";
const DAY_2 = "2026-12-02T10:00:05.000Z";
const DAY_3 = "2026-12-03T10:00:05.000Z";

describe("newestPricedNews", () => {
  it.each([
    [
      "the newest trade with both candles, whatever the guard did with it",
      [
        { newsId: "1", status: "taken" },
        { newsId: "2", status: "blocked_no_edge" },
      ],
      { "1": DAY_1, "2": DAY_2 },
      "2",
    ],
    [
      "not a newer headline with no price",
      [
        { newsId: "1", status: "blocked_by_cost" },
        { newsId: "3", status: "no_price" },
      ],
      { "1": DAY_1, "3": DAY_3 },
      "1",
    ],
    [
      "not a late or an overlapping headline",
      [
        { newsId: "1", status: "taken" },
        { newsId: "2", status: "skipped_late" },
        { newsId: "3", status: "skipped_overlap" },
      ],
      { "1": DAY_1, "2": DAY_2, "3": DAY_3 },
      "1",
    ],
    ["not a priced trade without its article", [{ newsId: "1", status: "taken" }], {}, null],
    ["none when no trade has a price", [{ newsId: "3", status: "no_price" }], { "3": DAY_3 }, null],
  ])("picks %s", (_name, trades, ingested, expected) => {
    expect(newestPricedNews(backtest(trades, ingested))).toBe(expected);
  });
});

describe("stepReplay", () => {
  const priced = backtest([{ newsId: "7", status: "taken" }], { "7": DAY_1 });
  const unpriced = backtest([{ newsId: "7", status: "no_price" }], { "7": DAY_1 });

  it.each([
    ["waits for the backtest", { status: "loading" } as const, "buy" as const, { kind: "wait" }],
    ["waits before the first read", { status: "idle" } as const, null, { kind: "wait" }],
    [
      "replays the newest priced headline",
      { status: "ready", data: priced } as const,
      "buy" as const,
      { kind: "ready", newsId: "7" },
    ],
    [
      "says why with no priced headline",
      { status: "ready", data: unpriced } as const,
      "buy" as const,
      { kind: "blocked", text: NOTHING_PRICED },
    ],
    [
      "says why when the backtest failed",
      { status: "error" } as const,
      "buy" as const,
      { kind: "blocked", text: BACKTEST_FAILED },
    ],
    [
      "never replays a sell rule",
      { status: "ready", data: priced } as const,
      "sell" as const,
      { kind: "blocked", text: SELL_NOT_REPLAYED },
    ],
  ])("%s", (_name, state, side, expected) => {
    expect(stepReplay(state, side)).toEqual(expected);
  });
});

describe("coinMatchText", () => {
  const news = { fetched: 120, named: 48, matched: 40, minCoinConfidence: 0.8 } as BacktestResponse["news"];
  const coin = { symbol: "JUP", coinName: "Jupiter", stock: null };
  const stock = { symbol: "NVDAx", coinName: null, stock: { ticker: "NVDA", company: "Nvidia" } };

  it.each([
    [
      "a coin: its tags, the name check and the confidence the backtest used",
      coin,
      ["JUP", "SOL"],
      "Angler tagged this headline JUP, SOL. 120 items for the ticker JUP, 48 that name Jupiter, 40 linked to it: only items whose coin Angler scored at 0.8 or more count, which leaves out a namesake or a passing mention. This headline is one of the 40 linked items.",
    ],
    [
      "a tokenized stock: its equity tag",
      stock,
      undefined,
      "Angler sent no coin tags with this headline. 120 items for the text Nvidia, 48 that carry the equity tag NVDA, 40 linked to it: only items whose company Angler scored at 0.8 or more count, which leaves out a namesake or a passing mention. This headline is one of the 40 linked items.",
    ],
  ])("%s", (_name, token, coins, expected) => {
    expect(coinMatchText({ news, token: { address: "x", ...token } }, coins)).toBe(expected);
  });
});

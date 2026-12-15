import { describe, expect, it } from "vitest";
import type { LatencyEntry } from "../schema/latency-schema";
import { computeLatencyTotals, medianDelay } from "./latency-totals";

describe("medianDelay", () => {
  it.each([
    ["the middle value of an odd count, whatever the order", ["300", "10", "60"], "60"],
    ["the mean of the two middle values of an even count, exact", ["10", "61.5", "300", "20"], "40.75"],
    ["null with no delay", [], null],
  ])("is %s", (_name, delays, expected) => {
    expect(medianDelay(delays)).toBe(expected);
  });
});

const swap = { txSignature: "sig", poolAddress: "pool", dex: "orca", timestamp: 1 };
const token = { address: "t", symbol: "AAA", name: "Token AAA", side: "buy" as const };
const news = {
  id: 1,
  title: "x",
  url: null,
  importanceScore: 1,
  publishedAt: "p",
  ingestedAt: "i",
  ingestLagSeconds: "1",
};
const matched = (delaySeconds: string, delayCostUsd: string): LatencyEntry => ({
  status: "matched",
  swap,
  token,
  news,
  delaySeconds,
  publication: { price: "1", candleTimestamp: 1 },
  amount: "1",
  fillPriceUsd: "1",
  delayCostUsd,
  delayCostShare: "0",
});

describe("computeLatencyTotals", () => {
  it("counts every outcome, takes the median over the swaps with news and sums the delay costs", () => {
    const entries: LatencyEntry[] = [
      matched("100", "2.5"),
      matched("300", "-0.75"),
      { status: "no_publication_price", reason: "no_candle", swap, token, news, delaySeconds: "200" },
      { status: "no_recent_news", swap, token, news, delaySeconds: "999999" },
      { status: "no_news", swap, token },
      { status: "news_not_covered", swap, token, coveredFrom: "c" },
      { status: "news_not_read", swap, token, reason: "rate_limited" },
      { status: "no_listed_coin", swap, token },
      { status: "quote_swap", swap },
      { status: "swap_not_priced", swap },
    ];
    expect(computeLatencyTotals(entries)).toEqual({
      swaps: 10,
      swapsWithNews: 3,
      swapsWithDelayCost: 2,
      swapsWithoutPublicationPrice: 1,
      swapsWithoutRecentNews: 1,
      swapsWithoutNews: 1,
      swapsNewsNotCovered: 1,
      swapsNewsNotRead: 1,
      swapsWithoutListedCoin: 1,
      quoteSwaps: 1,
      swapsNotPriced: 1,
      medianDelaySeconds: "200",
      totalDelayCostUsd: "1.75",
    });
  });

  it("has no median and a zero cost when no swap has news", () => {
    expect(computeLatencyTotals([{ status: "no_news", swap, token }])).toMatchObject({
      swapsWithNews: 0,
      medianDelaySeconds: null,
      totalDelayCostUsd: "0",
    });
  });

  it("does not lose a cent summing costs a double would round", () => {
    const totals = computeLatencyTotals([matched("1", "0.1"), matched("1", "0.2")]);
    expect(totals.totalDelayCostUsd).toBe("0.3");
  });
});

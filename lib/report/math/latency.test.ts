import { describe, expect, it } from "vitest";
import type { NewsItem } from "@/lib/angler/news/news";
import {
  computeDelayCost,
  delaySeconds,
  type EntryInput,
  latencyEntry as entryWith,
  newestNewsBefore,
  newsBeforeSwap,
  type TradedToken,
  withinNewsAge,
} from "./latency";
import { computeSwapCost } from "../../shared/market/swap-cost";
import { marketData, PARAMS, swap, TOKEN_A, USDC } from "@/tests/support/report-helpers";

const SWAP_TIMESTAMP = Date.UTC(2026, 11, 8, 12, 0, 30) / 1000;
const iso = (offsetSeconds: number) => new Date((SWAP_TIMESTAMP + offsetSeconds) * 1000).toISOString();

function news(id: number, ingestedOffset: number, overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id,
    sourceId: undefined,
    title: `Token AAA headline ${id}`,
    url: `https://news.example.test/${id}`,
    importanceScore: 70,
    coins: ["AAA"],
    coinEntities: [{ name: "Token AAA", symbol: "AAA", canonicalId: "AAA", confidence: 0.9 }],
    equityEntities: [],
    summary: undefined,
    publishedAt: iso(ingestedOffset - 5),
    ingestedAt: iso(ingestedOffset),
    late: false,
    ...overrides,
  };
}

describe("newestNewsBefore", () => {
  it("takes the newest item ingested before the swap, whatever the order of the items", () => {
    const items = [news(1, -3600), news(3, -60), news(2, -600), news(4, 60)];
    expect(newestNewsBefore(items, SWAP_TIMESTAMP)?.id).toBe(3);
    expect(newestNewsBefore([...items].reverse(), SWAP_TIMESTAMP)?.id).toBe(3);
  });

  it("skips a late item, even when it is the newest", () => {
    const items = [news(1, -3600), news(2, -60, { late: true })];
    expect(newestNewsBefore(items, SWAP_TIMESTAMP)?.id).toBe(1);
    expect(newestNewsBefore([news(2, -60, { late: true })], SWAP_TIMESTAMP)).toBeNull();
  });

  it("counts an item from its ingest time: published before the swap but ingested after it is not known yet", () => {
    const afterSwap = news(1, 10, { publishedAt: iso(-7200) });
    expect(newestNewsBefore([afterSwap], SWAP_TIMESTAMP)).toBeNull();
  });

  it("is strict at the swap's own second: one millisecond before counts, the swap's second does not", () => {
    const justBefore = news(1, 0, { ingestedAt: new Date(SWAP_TIMESTAMP * 1000 - 1).toISOString() });
    const atSwap = news(2, 0, { ingestedAt: new Date(SWAP_TIMESTAMP * 1000).toISOString() });
    expect(newestNewsBefore([justBefore, atSwap], SWAP_TIMESTAMP)?.id).toBe(1);
    expect(newestNewsBefore([atSwap], SWAP_TIMESTAMP)).toBeNull();
  });

  it("breaks a tie on the ingest time by the larger id, in any order", () => {
    const items = [news(5, -60), news(9, -60), news(7, -60)];
    expect(newestNewsBefore(items, SWAP_TIMESTAMP)?.id).toBe(9);
    expect(newestNewsBefore([...items].reverse(), SWAP_TIMESTAMP)?.id).toBe(9);
  });

  it("ignores an unreadable ingest time", () => {
    expect(newestNewsBefore([news(1, -60, { ingestedAt: "not a time" })], SWAP_TIMESTAMP)).toBeNull();
  });
});

describe("newsBeforeSwap", () => {
  it("keeps only the news of the token: the same ticker under another name is another coin", () => {
    const lookAlike = news(2, -30, {
      coinEntities: [{ name: "Another AAA", symbol: "AAA", canonicalId: "AAA", confidence: 0.9 }],
      equityEntities: [],
    });
    const items = [news(1, -600), lookAlike];
    expect(newsBeforeSwap(items, { symbol: "AAA", name: "Token AAA" }, SWAP_TIMESTAMP)?.id).toBe(1);
  });
});

describe("delaySeconds", () => {
  it("is exact to the millisecond", () => {
    expect(delaySeconds(iso(-60), SWAP_TIMESTAMP)).toBe("60");
    expect(delaySeconds("2026-12-08T12:00:00.500Z", SWAP_TIMESTAMP)).toBe("29.5");
  });
});

describe("computeDelayCost", () => {
  // 2 tokens against a price of 200 at publication: the buyer pays the rise, the seller the fall.
  it.each([
    ["costs a buyer the rise to the fill", "buy", "420", "210", "20", "0.05"],
    ["is a gain for a buyer when the price fell", "buy", "380", "190", "-20", "-0.05"],
    ["costs a seller the fall to the fill", "sell", "380", "190", "20", "0.05"],
    ["is a gain for a seller when the price rose", "sell", "420", "210", "-20", "-0.05"],
  ] as const)("%s", (_name, side, value, fillPriceUsd, delayCostUsd, delayCostShare) => {
    expect(computeDelayCost({ side, amount: "2", value, publicationPrice: "200" })).toEqual({
      fillPriceUsd,
      delayCostUsd,
      delayCostShare,
    });
  });

  it("stays exact on a price that a double cannot hold", () => {
    const result = computeDelayCost({ side: "buy", amount: "3", value: "0.3", publicationPrice: "0.1" });
    expect(result.delayCostUsd).toBe("0");
    expect(result.fillPriceUsd).toBe("0.1");
  });
});

const MAX_AGE_MINUTES = 60;
const latencyEntry = (input: Omit<EntryInput, "maxAgeMinutes">, maxAgeMinutes = MAX_AGE_MINUTES) =>
  entryWith({ ...input, maxAgeMinutes });

describe("withinNewsAge", () => {
  it("counts an article up to the millisecond before the limit, the same rule as the gauge's horizon", () => {
    const limitMs = MAX_AGE_MINUTES * 60_000;
    const justUnder = news(1, 0, { ingestedAt: new Date(SWAP_TIMESTAMP * 1000 - limitMs + 1).toISOString() });
    const atLimit = news(2, 0, { ingestedAt: new Date(SWAP_TIMESTAMP * 1000 - limitMs).toISOString() });
    expect(withinNewsAge(justUnder, SWAP_TIMESTAMP, MAX_AGE_MINUTES)).toBe(true);
    expect(withinNewsAge(atLimit, SWAP_TIMESTAMP, MAX_AGE_MINUTES)).toBe(false);
  });
});

describe("latencyEntry", () => {
  // Buys 0.5 TOKEN_A for 100 USDC at a market price of $1: value in is $100, so the fill is $200 per token.
  const row = computeSwapCost(swap({ timestamp: SWAP_TIMESTAMP }), marketData(), PARAMS);
  const coin = { address: TOKEN_A, symbol: "AAA", name: "Token AAA", decimals: 6, coingeckoCoinId: "token-a" };
  const traded: TradedToken = { side: "buy", address: TOKEN_A, coin };
  const covered = { coveredFrom: iso(-86_400 * 29), truncated: false };
  const publication = { candleTime: SWAP_TIMESTAMP - 3600, price: "190" };

  it("joins the article, the delay and the cost of the price move since the publication", () => {
    const entry = latencyEntry({ row, traded, news: { item: news(1, -600), ...covered }, publication });
    expect(entry).toMatchObject({
      status: "matched",
      swap: { txSignature: "sig-1" },
      token: { side: "buy", symbol: "AAA", address: TOKEN_A },
      news: {
        id: 1,
        title: "Token AAA headline 1",
        publishedAt: iso(-605),
        ingestedAt: iso(-600),
        ingestLagSeconds: "5",
      },
      delaySeconds: "600",
      publication: { price: "190", candleTimestamp: SWAP_TIMESTAMP - 3600 },
      amount: "0.5",
      fillPriceUsd: "200",
      delayCostUsd: "5",
    });
  });

  it("uses the amount sold and the value received for a sell", () => {
    const sell = computeSwapCost(
      swap({
        timestamp: SWAP_TIMESTAMP,
        sold: { address: TOKEN_A, amount: "0.5" },
        bought: { address: USDC, amount: "96" },
      }),
      marketData({ soldCandles: marketData().boughtCandles, boughtCandles: marketData().soldCandles }),
      PARAMS,
    );
    const entry = latencyEntry({
      row: sell,
      traded: { ...traded, side: "sell" },
      news: { item: news(1, -600), ...covered },
      publication,
    });
    // Sold 0.5 for $96 (96 USDC at $1): fill $192 against $190 at publication, so the seller gained $1.
    expect(entry).toMatchObject({ status: "matched", amount: "0.5", fillPriceUsd: "192", delayCostUsd: "-1" });
  });

  it("keeps the article and the delay when no candle opens at publication, and works out no cost", () => {
    const entry = latencyEntry({ row, traded, news: { item: news(1, -600), ...covered }, publication: null });
    expect(entry).toMatchObject({
      status: "no_publication_price",
      reason: "no_candle",
      delaySeconds: "600",
      news: { id: 1 },
    });
    expect(entry).not.toHaveProperty("delayCostUsd");
  });

  it("lists a swap with no news before it", () => {
    expect(latencyEntry({ row, traded, news: { item: null, ...covered }, publication: null }).status).toBe("no_news");
  });

  it("says the news was not read when the pages end after the swap, and no news when they reach it", () => {
    const cut = { item: null, coveredFrom: iso(600), truncated: true };
    expect(latencyEntry({ row, traded, news: cut, publication: null })).toMatchObject({
      status: "news_not_covered",
      coveredFrom: iso(600),
    });
    const reached = { ...cut, coveredFrom: iso(-600) };
    expect(latencyEntry({ row, traded, news: reached, publication: null }).status).toBe("no_news");
    expect(latencyEntry({ row, traded, news: { ...cut, truncated: false }, publication: null }).status).toBe("no_news");
  });

  it("lists a token with no listed coin, a swap of two quote assets and a swap with no market price", () => {
    expect(latencyEntry({ row, traded, news: null, publication: null }).status).toBe("no_listed_coin");
    expect(latencyEntry({ row, traded: null, news: null, publication: null }).status).toBe("quote_swap");
    const unpriced = computeSwapCost(swap(), marketData({ soldCandles: [] }), PARAMS);
    expect(latencyEntry({ row: unpriced, traded: null, news: null, publication: null }).status).toBe("swap_not_priced");
  });

  it("takes the age limit from the caller", () => {
    const item = news(1, -7200);
    expect(latencyEntry({ row, traded, news: { item, ...covered }, publication }, 60).status).toBe("no_recent_news");
    expect(latencyEntry({ row, traded, news: { item, ...covered }, publication }, 121).status).toBe("matched");
  });

  it("lists an article as old as the limit as no recent news, with its age, and works out no cost", () => {
    const old = news(1, -MAX_AGE_MINUTES * 60);
    const entry = latencyEntry({ row, traded, news: { item: old, ...covered }, publication });
    expect(entry).toMatchObject({ status: "no_recent_news", delaySeconds: String(MAX_AGE_MINUTES * 60) });
    expect(entry).not.toHaveProperty("delayCostUsd");
    const young = news(2, -MAX_AGE_MINUTES * 60 + 1);
    expect(latencyEntry({ row, traded, news: { item: young, ...covered }, publication }).status).toBe("matched");
  });

  it("does not price the fill against a candle that opens after the swap", () => {
    const at = { candleTime: SWAP_TIMESTAMP, price: "190" };
    const after = { candleTime: SWAP_TIMESTAMP + 1, price: "190" };
    const input = { row, traded, news: { item: news(1, -600), ...covered } };
    expect(latencyEntry({ ...input, publication: at }).status).toBe("matched");
    expect(latencyEntry({ ...input, publication: after })).toMatchObject({
      status: "no_publication_price",
      reason: "after_swap",
      delaySeconds: "600",
    });
  });

  it("names why there is no price at publication", () => {
    const input = { row, traded, news: { item: news(1, -600), ...covered } };
    expect(latencyEntry({ ...input, publication: "read_failed" })).toMatchObject({ reason: "read_failed" });
  });
});

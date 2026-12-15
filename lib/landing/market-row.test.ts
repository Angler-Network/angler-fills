import { describe, expect, it } from "vitest";
import type { PoolView } from "@/lib/spot/api";
import { sampleAddress } from "@/tests/support/solana-samples";
import { latestHeadline, marketRowOf } from "./market-row";

const TOKEN = sampleAddress(1);
const OTHER = sampleAddress(2);
const RULE = { maxLiquidityToVolume: "100", activeTradeShare: "0.25" };

const side = (address: string, symbol: string) => ({ address, symbol, name: symbol, coingeckoCoinId: symbol });

function pool(base: string, quote: string): PoolView {
  return {
    address: sampleAddress(3),
    name: "pool",
    baseToken: side(base, base === TOKEN ? "JUP" : "SOL"),
    quoteToken: side(quote, quote === TOKEN ? "JUP" : "SOL"),
    baseTokenPriceUsd: "130.5",
    quoteTokenPriceUsd: "0.195",
    reserveInUsd: "410010",
    volumeH24Usd: "90000",
    priceChangeH24Percent: "-1.25",
    transactionsH24: 1000,
    createdAt: null,
  };
}

const TOKEN_ROW = { address: TOKEN, stock: false, headlines: 35, latest: null };

describe("marketRowOf", () => {
  it.each([
    {
      name: "the base side: its price and Coingecko's 24h change",
      pools: [pool(TOKEN, OTHER)],
      price: "130.5",
      change: "-1.25",
    },
    {
      name: "the quote side: its own price, and no change, which is the base's",
      pools: [pool(OTHER, TOKEN)],
      price: "0.195",
      change: null,
    },
  ])("reads the token's side of its main pool, $name", ({ pools, price, change }) => {
    expect(marketRowOf(TOKEN_ROW, pools, RULE)).toMatchObject({
      symbol: "JUP",
      priceUsd: price,
      change24hPercent: change,
      liquidityUsd: "410010",
      headlines: 35,
    });
  });

  it("leaves out a token with no pool", () => {
    expect(marketRowOf(TOKEN_ROW, [], RULE)).toBeNull();
  });
});

describe("latestHeadline", () => {
  const article = (title: string, ingestedAt: string, url: string | null) => ({
    title,
    url,
    importanceScore: 40,
    publishedAt: ingestedAt,
    ingestedAt,
  });

  it("is the article Angler read last, with the site of its link", () => {
    const latest = latestHeadline({
      "1": article("older", "2026-12-10T10:00:00Z", "https://www.coindesk.com/a"),
      "2": article("newest", "2026-12-11T09:00:00Z", "https://techflowpost.com/b"),
      "3": article("middle", "2026-12-10T12:00:00Z", null),
    });
    expect(latest).toMatchObject({ title: "newest", site: "techflowpost.com" });
    expect(latestHeadline({})).toBeNull();
  });
});

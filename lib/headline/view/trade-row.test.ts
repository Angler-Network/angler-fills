import { describe, expect, it } from "vitest";
import type { Article } from "@/lib/headline/api";
import type { PricedTrade, SkippedOverlapTrade } from "@/lib/headline/types";
import { COST_NAME, tradeRowView } from "./trade-row";

const ENTRY_TIME = Date.parse("2026-12-08T10:01:00Z") / 1000;
const EXIT_TIME = Date.parse("2026-12-08T10:11:00Z") / 1000;

const leg = (sizeUsd: string, impactFraction: string, impactUsd: string) => ({ sizeUsd, impactFraction, impactUsd });

/** Size 1000 in a pool of 1998000, the price up 10%: the exit sells 1100. */
const trade: PricedTrade = {
  status: "taken",
  newsId: "7",
  ingestedAt: Date.parse("2026-12-08T10:00:07Z") / 1000,
  importanceScore: 90,
  entry: { candleTime: ENTRY_TIME, price: "2" },
  exit: { candleTime: EXIT_TIME, price: "2.2" },
  grossReturn: "0.1",
  grossUsd: "100",
  estimate: {
    sizeUsd: "1000",
    poolLiquidityUsd: "1998000",
    liquidityAsOf: "today",
    networkFee: { lamports: 5000, usdPerLeg: "0.001", solPriceUsd: "200" },
    entry: leg("1000", "0.001", "1"),
    exit: leg("1000", "0.001", "1"),
    totalUsd: "2.002",
    estimatedCostBps: "20.02",
    limitBps: "50",
  },
  realisedCost: {
    entry: leg("1000", "0.001", "1"),
    exit: leg("1100", "0.0011", "1.21"),
    totalUsd: "2.212",
    totalBps: "22.12",
  },
  netUsd: "97.788",
  netReturn: "0.097788",
};

const article: Article = {
  title: "Token A lists on a big exchange",
  url: "https://news.example.test/a",
  publishedAt: "2026-12-08T10:00:00Z",
  ingestedAt: "2026-12-08T10:00:07Z",
  importanceScore: 90,
};

describe("tradeRowView", () => {
  it("shows a taken trade with its article, both candles, the gate and the realised cost", () => {
    const row = tradeRowView(trade, article);
    expect(row).toMatchObject({
      statusLabel: "Taken",
      reason: null,
      counted: true,
      ingestedText: "2026-12-08 10:00:07 UTC",
      article: {
        title: "Token A lists on a big exchange",
        url: "https://news.example.test/a",
        publishedText: "2026-12-08 10:00:00 UTC",
      },
      entry: { timeText: "2026-12-08 10:01:00 UTC", priceText: "$2" },
      exit: { timeText: "2026-12-08 10:11:00 UTC", priceText: "$2.2" },
      money: {
        grossText: "$100.0000",
        grossReturnText: "10%",
        grossTone: "up",
        estimatedBpsText: "20.0 bps",
        limitBpsText: "50.0 bps",
        realisedUsdText: "$2.2120",
        realisedBpsText: "22.1 bps",
        netText: "$97.7880",
        netTone: "up",
      },
    });
  });

  it("shows the ingest second the engine used, not the article's own time cut down", () => {
    const fractional = { ...article, ingestedAt: "2026-12-08T10:00:06.250Z" };
    const row = tradeRowView(trade, fractional);
    expect(row.ingestedText).toBe("2026-12-08 10:00:07 UTC");
    expect(row.article).not.toHaveProperty("ingestedText");
  });

  it("lists every input of the cost as an exact value, with the liquidity named as today's", () => {
    const exact = Object.fromEntries((tradeRowView(trade, article).money?.exact ?? []).map((v) => [v.label, v.value]));
    expect(exact["Ingest time used, unix seconds, rounded up"]).toBe(String(trade.ingestedAt));
    expect(exact["Size"]).toBe("1000");
    expect(exact["Pool liquidity, today's value, not at the time of the news"]).toBe("1998000");
    expect(exact["SOL price"]).toBe("200");
    expect(exact["Network fee, lamports per swap"]).toBe("5000");
    expect(exact[`${COST_NAME}: exit size`]).toBe("1100");
    expect(exact["Net"]).toBe("97.788");
  });

  it("marks a blocked trade as not counted and says why", () => {
    const row = tradeRowView({ ...trade, status: "blocked_by_cost" }, undefined);
    expect(row).toMatchObject({ statusLabel: "Blocked by cost", counted: false, article: null });
    expect(row.reason).toMatch(/20\.0 bps.*50\.0 bps/);
    expect(row.money).not.toBeNull();
  });

  it("gives an item that was not traded a reason and no figures", () => {
    const overlap: SkippedOverlapTrade = {
      status: "skipped_overlap",
      newsId: "8",
      ingestedAt: trade.ingestedAt,
      importanceScore: 80,
      openTradeNewsId: "7",
      openUntil: EXIT_TIME,
    };
    const row = tradeRowView(overlap, undefined);
    expect(row).toMatchObject({
      statusLabel: "Skipped, trade open",
      counted: false,
      entry: null,
      exit: null,
      money: null,
    });
    expect(row.reason).toContain("news 7");
  });
});

describe("entry wait", () => {
  it.each([
    ["53 s when the candle opens within a minute", 10 * 60 + 60, "53 s"],
    ["3 min 43 s in a sparse series", 10 * 60 + 7 + 223, "3 min 43 s"],
    ["0 s when the candle opens in the ingest second", 10 * 60 + 7, "0 s"],
  ])("is %s", (_name, secondsAfterTen, expected) => {
    const entryTime = Date.parse("2026-12-08T10:00:00Z") / 1000 + secondsAfterTen - 10 * 60;
    const row = tradeRowView({ ...trade, entry: { candleTime: entryTime, price: "2" } }, article);
    expect(row.entryWaitText).toBe(expected);
  });

  it("has none for a trade without an entry candle", () => {
    const row = tradeRowView(
      {
        status: "no_price",
        newsId: "7",
        ingestedAt: trade.ingestedAt,
        importanceScore: 90,
        missing: "entry",
        entry: null,
      },
      article,
    );
    expect(row.entryWaitText).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { inImportanceBand, inLiquidityBand, newestNews, pastItems, pickCandidates, withinCandleBudget } from "./select";
import { at, news, PARAMS, pool, token } from "./test-helpers";

const iso = (minutes: number) => new Date(at(minutes) * 1000).toISOString();

describe("inImportanceBand", () => {
  it("passes the limit in both directions", () => {
    expect(inImportanceBand(60, 50, 10)).toBe(true);
    expect(inImportanceBand(40, 50, 10)).toBe(true);
    expect(inImportanceBand(61, 50, 10)).toBe(false);
    expect(inImportanceBand(39, 50, 10)).toBe(false);
  });
});

describe("inLiquidityBand", () => {
  it("passes a ratio of the band in both directions and no further", () => {
    expect(inLiquidityBand("500", "100", "5")).toBe(true);
    expect(inLiquidityBand("20", "100", "5")).toBe(true);
    expect(inLiquidityBand("500.01", "100", "5")).toBe(false);
    expect(inLiquidityBand("19.99", "100", "5")).toBe(false);
  });

  it("never passes a liquidity of zero", () => {
    expect(inLiquidityBand("0", "100", "5")).toBe(false);
  });
});

describe("pickCandidates", () => {
  const own = { address: "own", liquidityUsd: "1000" };
  const quote = ["usdc"];

  it("keeps listed tokens in the band, once, and not the card's token or a quote asset", () => {
    const pools = [
      pool(token("own"), "1000"),
      pool(token("near"), "2000"),
      pool(token("near"), "1500", "second"),
      pool(token("far"), "900000"),
      pool(token("usdc"), "1200"),
      pool(token("unlisted", { coingeckoCoinId: undefined }), "1200"),
      pool(token("nolq"), null),
      pool(token("small"), "250"),
    ];
    const picked = pickCandidates(pools, own, quote, PARAMS, 10);
    expect(picked.map((candidate) => candidate.token.address)).toEqual(["near", "small"]);
    expect(picked[0]).toMatchObject({ poolAddress: "pool-near", liquidityUsd: "2000" });
  });

  it("stops at the limit", () => {
    const pools = [pool(token("a"), "1000"), pool(token("b"), "1000"), pool(token("c"), "1000")];
    expect(pickCandidates(pools, own, quote, PARAMS, 2)).toHaveLength(2);
  });
});

describe("newestNews", () => {
  const now = new Date(at(100) * 1000);

  it("is the latest ingest, and on a tie the larger id", () => {
    const items = [news(1, { ingestedAt: iso(5) }), news(2, { ingestedAt: iso(9) }), news(3, { ingestedAt: iso(9) })];
    expect(newestNews(items, now)?.id).toBe(3);
  });

  it("skips late items and items ingested after now", () => {
    const items = [
      news(1, { ingestedAt: iso(5) }),
      news(2, { ingestedAt: iso(9), late: true }),
      news(3, { ingestedAt: iso(101) }),
    ];
    expect(newestNews(items, now)?.id).toBe(1);
  });

  it("is null with no item", () => {
    expect(newestNews([], now)).toBeNull();
  });
});

describe("pastItems", () => {
  const now = new Date(at(1000) * 1000);
  const newest = news(9, { importanceScore: 50 });
  const params = { importanceBand: 10, horizonMinutes: 60 };

  it("keeps items in the importance band, not the newest itself, not late", () => {
    const items = [
      news(1, { importanceScore: 45 }),
      news(2, { importanceScore: 70 }),
      news(3, { importanceScore: 60 }),
      news(4, { importanceScore: 55, late: true }),
      news(9, { importanceScore: 50 }),
    ];
    expect(pastItems(items, newest, now, params, 10).map((item) => item.id)).toEqual([3, 1].sort((a, b) => b - a));
  });

  it("leaves out an item whose horizon has not run out, and keeps one that ended exactly now", () => {
    const items = [news(1, { publishedAt: iso(940) }), news(2, { publishedAt: iso(941) })];
    expect(pastItems(items, newest, now, params, 10).map((item) => item.id)).toEqual([1]);
  });

  it("returns the newest first and at most the limit", () => {
    const items = [news(1, { ingestedAt: iso(1) }), news(2, { ingestedAt: iso(3) }), news(3, { ingestedAt: iso(2) })];
    expect(pastItems(items, newest, now, params, 2).map((item) => item.id)).toEqual([2, 3]);
  });
});

describe("withinCandleBudget", () => {
  it("takes one of each group in turn, so a busy token does not use the whole budget", () => {
    expect(withinCandleBudget([["a1", "a2", "a3"], ["b1"], ["c1", "c2"]], 5)).toEqual(["a1", "b1", "c1", "a2", "c2"]);
  });

  it("stops at the cap", () => {
    expect(
      withinCandleBudget(
        [
          ["a1", "a2"],
          ["b1", "b2"],
        ],
        3,
      ),
    ).toEqual(["a1", "b1", "a2"]);
    expect(withinCandleBudget([["a1"]], 0)).toEqual([]);
  });
});

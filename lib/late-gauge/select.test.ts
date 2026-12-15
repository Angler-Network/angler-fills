import { describe, expect, it } from "vitest";
import { inImportanceBand, inLiquidityBand, newestNews, pastItems, pickCandidates, withinCandleBudget } from "./select";
import { at, news, PARAMS, pool, token } from "@/tests/support/gauge-helpers";

const iso = (minutes: number) => new Date(at(minutes) * 1000).toISOString();

describe("the bands pass their limit and nothing beyond it", () => {
  it.each([
    [60, true],
    [40, true],
    [61, false],
    [39, false],
  ])("importance %i against 50 (band 10): %s", (importance, expected) => {
    expect(inImportanceBand(importance, 50, 10)).toBe(expected);
  });

  it.each([
    ["500", true],
    ["20", true],
    ["500.01", false],
    ["19.99", false],
    ["0", false],
  ])("liquidity %s against 100 (band 5): %s", (liquidity, expected) => {
    expect(inLiquidityBand(liquidity, "100", "5")).toBe(expected);
  });
});

describe("pickCandidates", () => {
  const own = { address: "own", liquidityUsd: "1000" };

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
    const picked = pickCandidates(pools, own, ["usdc"], PARAMS, 10);
    expect(picked.map((candidate) => candidate.token.address)).toEqual(["near", "small"]);
    expect(picked[0]).toMatchObject({ poolAddress: "pool-near", liquidityUsd: "2000" });
    expect(pickCandidates(pools, own, ["usdc"], PARAMS, 1)).toHaveLength(1);
  });
});

describe("newestNews", () => {
  it("is the latest ingest known at now, on a tie the larger id, never a late item", () => {
    const now = new Date(at(100) * 1000);
    const items = [
      news(1, { ingestedAt: iso(5) }),
      news(2, { ingestedAt: iso(9) }),
      news(3, { ingestedAt: iso(9) }),
      news(4, { ingestedAt: iso(50), late: true }),
      news(5, { ingestedAt: iso(101) }),
    ];
    expect(newestNews(items, now)?.id).toBe(3);
    expect(newestNews([], now)).toBeNull();
  });
});

describe("pastItems", () => {
  const now = new Date(at(1000) * 1000);
  const newest = news(9, { importanceScore: 50 });
  const params = { importanceBand: 10, horizonMinutes: 60 };

  it("keeps only what a trader could have known and had time to play out", () => {
    const items = [
      news(1, { importanceScore: 45 }),
      news(2, { importanceScore: 70 }),
      news(3, { importanceScore: 55, late: true }),
      news(9),
      // Ingested after the gauge time: a gauge as of a past time must not see it.
      news(4, { ingestedAt: iso(1001) }),
      // The horizon ends exactly now, or one minute later.
      news(5, { publishedAt: iso(940) }),
      news(6, { publishedAt: iso(941) }),
    ];
    expect(pastItems(items, newest, now, params, 10).map((item) => item.id)).toEqual([5, 1]);
  });

  it("returns the newest first and at most the limit", () => {
    const items = [news(1, { ingestedAt: iso(1) }), news(2, { ingestedAt: iso(3) }), news(3, { ingestedAt: iso(2) })];
    expect(pastItems(items, newest, now, params, 2).map((item) => item.id)).toEqual([2, 3]);
  });
});

describe("withinCandleBudget", () => {
  it("takes one of each group in turn and stops at the cap", () => {
    const groups = [["a1", "a2", "a3"], ["b1"], ["c1", "c2"]];
    expect(withinCandleBudget(groups, 5)).toEqual(["a1", "b1", "c1", "a2", "c2"]);
    expect(withinCandleBudget(groups, 2)).toEqual(["a1", "b1"]);
  });
});

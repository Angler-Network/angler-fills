import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import type { PricedTrade, TradeResult } from "@/lib/headline/types";
import { leaveOnePublisherOut, publisherDomain } from "./by-publisher";
import { spreadOf } from "./stats";

const priced = (newsId: string, grossReturn: string, status: PricedTrade["status"] = "taken"): TradeResult =>
  ({ status, newsId, grossReturn }) as PricedTrade;

const skipped = (newsId: string): TradeResult => ({
  status: "skipped_late",
  newsId,
  ingestedAt: 0,
  importanceScore: 50,
});

describe("publisherDomain", () => {
  it.each([
    ["https://www.CryptoBriefing.com/a?b=1", "cryptobriefing.com"],
    ["https://t.me/channel/42", "t.me"],
    ["http://news.www.example.org/x", "news.www.example.org"],
    ["https://WWW.AMBCRYPTO.COM", "ambcrypto.com"],
    [null, null],
    [undefined, null],
    ["not a link", null],
  ])("%s is %s", (url, domain) => {
    expect(publisherDomain(url)).toBe(domain);
  });
});

describe("leaveOnePublisherOut", () => {
  const trades = [
    priced("1", "0.0010"),
    priced("2", "-0.0020", "blocked_by_cost"),
    priced("3", "0.0005"),
    priced("4", "0.0030", "blocked_no_edge"),
    priced("5", "0.0001"),
    skipped("6"),
  ];
  const articles = {
    "1": { url: "https://www.a.com/x" },
    "2": { url: "https://a.com/y" },
    "3": { url: "https://t.me/one" },
    "4": { url: null },
    "5": { url: "https://b.com/z" },
    "6": { url: "https://c.com/never-priced" },
  };
  const bps = { "1": "10", "2": "-20", "3": "5", "4": "30", "5": "1" } as const;
  const result = leaveOnePublisherOut(trades, articles);
  const medianOf = (ids: readonly (keyof typeof bps)[]) => spreadOf(ids.map((id) => new Decimal(bps[id]))).median;

  it("takes every trade with an entry and an exit price, any status, and only those", () => {
    expect(result.baseline).toEqual({ n: 5, medianBps: medianOf(["1", "2", "3", "4", "5"]) });
  });

  it.each([
    ["a.com", 2, 3, ["1", "2"], medianOf(["3", "4", "5"])],
    ["b.com", 1, 4, ["5"], medianOf(["1", "2", "3", "4"])],
    ["t.me", 1, 4, ["3"], medianOf(["1", "2", "4", "5"])],
    [null, 1, 4, ["4"], medianOf(["1", "2", "3", "5"])],
  ])("%s: %i out, %i left, the median of the rest", (domain, out, left, newsIds, median) => {
    expect(result.domains.find((group) => group.domain === domain)).toEqual({
      domain,
      out,
      left,
      medianLeftBps: median,
      newsIds,
    });
  });

  it("sorts by headlines left out, then by domain, the headlines with no link last among equals", () => {
    expect(result.domains.map((group) => group.domain)).toEqual(["a.com", "b.com", "t.me", null]);
  });

  it("gives no median, not zero, when the domain left out holds every headline", () => {
    const one = leaveOnePublisherOut([priced("1", "0.001"), priced("2", "0.002")], {
      "1": { url: "https://x.com/1" },
      "2": { url: "https://www.x.com/2" },
    });
    expect(one.domains).toEqual([{ domain: "x.com", out: 2, left: 0, medianLeftBps: null, newsIds: ["1", "2"] }]);
  });

  it("gives an empty view with no priced trade", () => {
    expect(leaveOnePublisherOut([skipped("1")], {})).toEqual({ baseline: { n: 0, medianBps: null }, domains: [] });
  });
});

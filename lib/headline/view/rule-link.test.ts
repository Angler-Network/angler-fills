import { describe, expect, it } from "vitest";
import { lateEntryPageUrl, readReplayLink, readRuleLink, replayPageUrl, rulePageUrl } from "./rule-link";

const MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const DEFAULTS = {
  token: MINT,
  side: "buy",
  minImportance: "20",
  keyword: "",
  sizeUsd: "1000",
  holdingMinutes: "60",
  maxCostBps: "100",
};
const OTHER = "So11111111111111111111111111111111111111112";

describe("readRuleLink", () => {
  it("opens a copied link on the same rule", () => {
    const url = new URL(
      rulePageUrl({
        ...DEFAULTS,
        side: "sell",
        minImportance: 30,
        sizeUsd: "5000",
        holdingMinutes: 15,
        keyword: "etf",
      }),
      "https://fills.example",
    );
    expect(readRuleLink(Object.fromEntries(url.searchParams), DEFAULTS)).toEqual({
      values: { ...DEFAULTS, side: "sell", minImportance: "30", sizeUsd: "5000", holdingMinutes: "15", keyword: "etf" },
      invalid: [],
    });
  });

  it.each([
    ["no query", {}, DEFAULTS, []],
    ["the token only, as the spot screen links", { token: OTHER }, { ...DEFAULTS, token: OTHER }, []],
    ["an importance above 100", { token: OTHER, minImportance: "300" }, DEFAULTS, ["minImportance"]],
    [
      "a word for the importance and the hold",
      { minImportance: "x", holdingMinutes: "x" },
      DEFAULTS,
      ["minImportance", "holdingMinutes"],
    ],
    ["a size of zero", { sizeUsd: "0" }, DEFAULTS, ["sizeUsd"]],
  ])("%s", (_name, params, values, invalid) => {
    const link = readRuleLink(params, DEFAULTS);
    expect(link.values).toEqual(values);
    expect([...link.invalid].sort()).toEqual([...invalid].sort());
  });
});

describe("readReplayLink", () => {
  const replayLink = Object.fromEntries(
    new URL(replayPageUrl({ ...DEFAULTS, side: "buy", minImportance: 20, holdingMinutes: 60 }), "https://fills.example")
      .searchParams,
  );

  it.each([
    ["the landing's replay link", replayLink, true],
    ["the rule's own link", { ...replayLink, replay: undefined }, false],
    ["another replay value", { ...replayLink, replay: "all" }, false],
    ["an invalid rule, so the defaults would be replayed", { ...replayLink, sizeUsd: "0" }, false],
  ])("%s", (_name, params, replays) => {
    expect(readReplayLink(params, readRuleLink(params, DEFAULTS))).toBe(replays);
  });

  it("opens the same rule as the rule's own link", () => {
    expect(readRuleLink(replayLink, DEFAULTS)).toEqual({ values: DEFAULTS, invalid: [] });
  });
});

describe("lateEntryPageUrl", () => {
  const rule = { ...DEFAULTS, side: "buy", minImportance: 20, holdingMinutes: 60 } as const;

  it("opens the same rule as the rule's own link, on the late-entry card", () => {
    const link = lateEntryPageUrl(rule);
    expect(link).toBe(`${rulePageUrl(rule)}#late-entry`);
    const url = new URL(link, "https://fills.example");
    expect(url.hash).toBe("#late-entry");
    expect(readRuleLink(Object.fromEntries(url.searchParams), DEFAULTS)).toEqual({ values: DEFAULTS, invalid: [] });
  });
});

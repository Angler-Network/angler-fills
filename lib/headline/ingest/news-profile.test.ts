import { describe, expect, it } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { offeredTokens, readNewsProfile } from "./news-profile";
import { profileRecording } from "./backtest/recording";

const demo = parseConfig(reportEnv);
const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

// Reads the recorded fixtures: the figures change when they are recorded again, so only what must always hold is checked.
describe("readNewsProfile in demo mode", () => {
  it("counts the recorded headlines of a token by importance, none under the importance they were recorded for", async () => {
    const profile = await readNewsProfile(JUP, demo);
    expect(profile.unavailable).toBeNull();
    expect(profile.total).toBeGreaterThan(0);
    expect(profile.buckets.reduce((sum, count) => sum + count, 0)).toBe(profile.total);
    expect(profile.highest).toBeGreaterThanOrEqual(profile.floor);
    expect(profile.buckets.slice(0, Math.floor(profile.floor / 10)).every((count) => count === 0)).toBe(true);
  });

  it("offers the recorded tokens that have headlines, the one with most first, and no stablecoin", async () => {
    const { candidates } = await readNewsProfile(JUP, demo);
    expect(candidates.map(({ address }) => address)).toContain(JUP);
    expect(candidates.map(({ symbol }) => symbol)).not.toContain("USDT");
    const counts = candidates.map(({ count }) => count);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
  });

  it("says why a token that was not recorded has no news, and still offers the others", async () => {
    const profile = await readNewsProfile("Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", demo);
    expect(profile.total).toBe(0);
    expect(profile.unavailable).not.toBeNull();
    expect(profile.candidates.length).toBeGreaterThan(0);
  });
});

describe("offeredTokens in live mode", () => {
  const NVDAX = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
  const live = parseConfig({
    ...reportEnv,
    DEMO_MODE: "false",
    COINGECKO_API_KEY: "fake",
    HEADLINE_SUGGESTED_TOKENS: `${JUP},${NVDAX}`,
    TOKENIZED_STOCKS: `${NVDAX}:NVDA:Nvidia`,
  });

  it("offers the configured crypto tokens and every tokenized stock, each once", async () => {
    expect(await offeredTokens(live)).toEqual([JUP, NVDAX]);
  });

  it.each([
    ["a coin counts every importance", JUP, 0],
    ["a tokenized stock counts from the stock floor", NVDAX, 20],
  ])("%s", async (_name, token, floor) => {
    expect((await profileRecording(token, live, new Date())).newsMinImportance).toBe(floor);
  });
});

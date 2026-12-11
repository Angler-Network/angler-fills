import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config";
import { buildBacktest } from "@/lib/headline/ingest/build-backtest";
import { backtestWindow } from "@/lib/headline/ingest/window";
import type { Rule } from "@/lib/headline/types";
import { ohlcvBody, poolListBody } from "@/lib/report/ingest/test-fixtures";
import { reportEnv, REPORT_SOL, REPORT_USDC } from "@/lib/test/report-env";
import { sampleAddress } from "@/lib/test/solana-samples";
import { recordHeadlineBacktest } from "./headline";
import { createRecorder } from "./recorder";

const fixtures = vi.hoisted(() => ({ dir: "" }));

vi.mock("@/lib/fixtures-dir", () => ({
  get FIXTURES_DIR() {
    return fixtures.dir;
  },
}));
vi.mock("./criteria", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./criteria")>()),
  NEWS_REQUEST_INTERVAL_MS: 0,
  PUBLIC_REQUEST_INTERVAL_MS: 0,
}));

const NOW = new Date("2026-12-08T12:00:00.000Z");
const TOKEN = sampleAddress(1);
const SYMBOL = TOKEN.slice(0, 4);
const MAIN_POOL = sampleAddress(2);
const JUNK_POOL = sampleAddress(4);
const JUNK_TOKEN = sampleAddress(5);
const SOL_SYMBOL = REPORT_SOL.slice(0, 4);
const SOL_POOL = sampleAddress(3);
const COIN_ID = "token-a";
const COIN_NAME = "Token A";
const SECONDS_PER_HOUR = 3600;
const NEWS_AGE_SECONDS = SECONDS_PER_HOUR;
const OLD_NEWS_AGE_SECONDS = 5 * 24 * SECONDS_PER_HOUR;

const config = parseConfig({ ...reportEnv, ANGLER_API_KEY: "fakefakefake" });

const RULE: Rule = { token: TOKEN, minImportance: 70, sizeUsd: "1000", holdingMinutes: 30, maxCostBps: "50" };

/** Coingecko lists the look-alike's pool first, as it does for the SOL mint. */
const tokenPools = poolListBody(
  [
    { address: JUNK_POOL, base: TOKEN, quote: JUNK_TOKEN, reserve: "1700000000" },
    { address: MAIN_POOL, base: TOKEN, quote: REPORT_USDC, reserve: "1998000" },
  ],
  { [TOKEN]: COIN_ID, [REPORT_USDC]: "usd-coin" },
);
const solPools = poolListBody([{ address: SOL_POOL, base: REPORT_SOL, quote: REPORT_USDC, reserve: "5000000" }], {
  [REPORT_SOL]: "solana",
  [REPORT_USDC]: "usd-coin",
});

function newsItem(id: number, ageSeconds: number, name: string, symbol: string) {
  const ingested = new Date(NOW.getTime() - ageSeconds * 1000).toISOString();
  return {
    id,
    title: `Headline ${id}`,
    importance_score: 90,
    coins: [symbol],
    entities: [{ type: "coin", name, symbol, confidence: 1 }],
    published_at: ingested,
    ingested_at: ingested,
    late: false,
  };
}

/** Angler's coin for the SOL mint is "Solana", not Coingecko's "Wrapped SOL". The old item needs a window of its own. */
function newsBody(coin: string) {
  if (coin === SOL_SYMBOL.toUpperCase()) return { items: [newsItem(9, NEWS_AGE_SECONDS, "Solana", coin)] };
  return {
    items: [
      newsItem(7, NEWS_AGE_SECONDS, COIN_NAME, coin),
      newsItem(8, OLD_NEWS_AGE_SECONDS, COIN_NAME, coin),
      newsItem(10, NEWS_AGE_SECONDS, "Another coin", coin),
    ],
  };
}

function answer(url: URL): unknown {
  if (url.host === "angler.example.test") return newsBody(url.searchParams.get("coin") ?? "");
  if (url.pathname.endsWith(`/tokens/${REPORT_SOL}/pools`)) return solPools;
  if (url.pathname.endsWith(`/tokens/${TOKEN}/pools`)) return tokenPools;
  if (url.pathname === `/api/v3/coins/${COIN_ID}`) return { id: COIN_ID, name: COIN_NAME };
  if (url.pathname.endsWith("/ohlcv/minute")) {
    const { searchParams } = url;
    return ohlcvBody(2, Number(searchParams.get("before_timestamp")), Number(searchParams.get("limit")));
  }
  throw new Error(`the test has no answer for ${url.toString()}`);
}

beforeAll(() => {
  fixtures.dir = mkdtempSync(path.join(tmpdir(), "fills-headline-"));
  mkdirSync(fixtures.dir, { recursive: true });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => new Response(JSON.stringify(answer(new URL(String(url)))), { status: 200 })),
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
  rmSync(fixtures.dir, { recursive: true, force: true });
});

function writeManifest(headline: unknown) {
  writeFileSync(
    path.join(fixtures.dir, "manifest.json"),
    JSON.stringify({
      recordedAt: NOW.toISOString(),
      network: "solana",
      sources: { spot: "geckoterminal-public", report: null },
      wallet: null,
      tokens: [],
      pools: [],
      swapTxHashes: [],
      news: null,
      headline,
    }),
  );
}

describe("the backtest route and the recorder", () => {
  it("build the same requests: demo mode finds every fixture the recorder wrote and calls nothing", async () => {
    const recorder = createRecorder(config, fixtures.dir);
    const token = { address: TOKEN, symbol: SYMBOL };
    const headline = await recordHeadlineBacktest(recorder, config, fixtures.dir, token, NOW);
    await recordHeadlineBacktest(recorder, config, fixtures.dir, { address: REPORT_SOL, symbol: SOL_SYMBOL }, NOW);
    writeManifest(headline);
    const calls = vi.mocked(fetch).mock.calls.length;

    const response = await buildBacktest(RULE, config);

    expect(vi.mocked(fetch).mock.calls).toHaveLength(calls);
    expect(response.provenance.readAt).toBe(NOW.toISOString());
    expect(response.newsProvenance.readAt).toBe(NOW.toISOString());
    expect(response.news).toMatchObject({
      from: backtestWindow(NOW, config.headline.newsDays).from.toISOString(),
      askedMinImportance: RULE.minImportance,
      fetched: 3,
      matched: 2,
      beforeCandles: 0,
      unavailable: null,
    });
    expect(response.token.coinName).toBe(COIN_NAME);
    expect(response.sol?.poolAddress).toBe(SOL_POOL);
    expect(response.pool).toMatchObject({ address: MAIN_POOL, notice: null });
    expect(response.candles.windows).toEqual({ planned: 2, read: 2 });
    expect(response.candles.coveredTo).toBeGreaterThan(response.candles.coveredFrom ?? Infinity);
    expect(response.result.trades.map((trade) => trade.newsId)).toEqual(["8", "7"]);
    expect(response.result.totals.newsItems).toBe(2);
    expect(response.articles["7"]?.title).toBe("Headline 7");

    const native = await buildBacktest({ ...RULE, token: REPORT_SOL }, config);
    expect(native.token.coinName).toBeNull();
    expect(native.news).toMatchObject({ fetched: 1, matched: 1, unavailable: null });
    expect(native.result.trades.map((trade) => trade.newsId)).toEqual(["9"]);
  });

  it("keeps the newest windows when the call budget is smaller than the need, and counts the rest as not run", async () => {
    const limited = parseConfig({ ...reportEnv, ANGLER_API_KEY: "fakefakefake", HEADLINE_MAX_COINGECKO_CALLS: "1" });
    const response = await buildBacktest(RULE, limited);
    expect(response.candles.windows).toEqual({ planned: 2, read: 1 });
    expect(response.news).toMatchObject({ matched: 2, beforeCandles: 1 });
    expect(response.result.trades.map((trade) => trade.newsId)).toEqual(["7"]);
  });

  it("says a demo rule below the recorded importance has no news, in place of an empty result", async () => {
    const response = await buildBacktest({ ...RULE, minImportance: RULE.minImportance - 1 }, config);
    expect(response.news.unavailable).toContain(`importance ${RULE.minImportance} and above`);
    expect(response.result.trades).toEqual([]);
  });
});

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { buildBacktest } from "@/lib/headline/ingest/backtest/build-backtest";
import { backtestWindow } from "@/lib/headline/ingest/window";
import type { Rule } from "@/lib/headline/types";
import { ohlcvBody, poolListBody } from "@/tests/support/report-fixtures";
import { reportEnv, REPORT_SOL, REPORT_USDC } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";
import { backtestTokens, recordHeadlineBacktest, recordHeadlineBacktests } from "./headline";
import { parseRecorderEnv } from "../env";
import { createRecorder } from "../recorder";

const fixtures = vi.hoisted(() => ({ dir: "" }));

vi.mock("@/lib/config/fixtures-dir", () => ({
  get FIXTURES_DIR() {
    return fixtures.dir;
  },
}));
vi.mock("../criteria", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../criteria")>()),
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
const OLD_NEWS_IMPORTANCE = 75;

const config = parseConfig({ ...reportEnv, ANGLER_API_KEY: "fakefakefake" });
const recorderEnv = parseRecorderEnv(reportEnv);

const RULE: Rule = {
  token: TOKEN,
  side: "buy",
  minImportance: 70,
  keyword: "",
  sizeUsd: "1000",
  holdingMinutes: 30,
  maxCostBps: "50",
};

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

function newsItem(id: number, ageSeconds: number, name: string, symbol: string, importance = 90) {
  const ingested = new Date(NOW.getTime() - ageSeconds * 1000).toISOString();
  return {
    id,
    title: `${name} headline ${id}`,
    importance_score: importance,
    coins: [symbol],
    entities: [{ type: "coin", name, symbol, confidence: 1 }],
    published_at: ingested,
    ingested_at: ingested,
    late: false,
  };
}

/** Angler's coin for the SOL mint is "Solana", not Coingecko's "Wrapped SOL". The old item needs a window of its own. */
function newsBody(coin: string, minImportance: number) {
  const items =
    coin === SOL_SYMBOL.toUpperCase()
      ? [newsItem(9, NEWS_AGE_SECONDS, "Solana", coin)]
      : [
          newsItem(7, NEWS_AGE_SECONDS, COIN_NAME, coin),
          newsItem(8, OLD_NEWS_AGE_SECONDS, COIN_NAME, coin, OLD_NEWS_IMPORTANCE),
          newsItem(10, NEWS_AGE_SECONDS, "Another coin", coin),
        ];
  // Angler answers only the items at or above the importance asked for.
  return { items: items.filter((item) => item.importance_score >= minImportance) };
}

function answer(url: URL): unknown {
  if (url.host === "angler.example.test")
    return newsBody(url.searchParams.get("coin") ?? "", Number(url.searchParams.get("min_importance") ?? 0));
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
    const recorder = createRecorder(config, recorderEnv, fixtures.dir);
    const token = { address: TOKEN, symbol: SYMBOL };
    const headline = await recordHeadlineBacktests(
      recorder,
      config,
      recorderEnv.headlineMaxWindows,
      fixtures.dir,
      [token, { address: REPORT_SOL, symbol: SOL_SYMBOL }],
      [],
      NOW,
    );
    expect(headline.map(({ mint, minImportance }) => [mint, minImportance])).toEqual([
      [TOKEN, 70],
      [REPORT_SOL, 70],
    ]);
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
    expect(response.articles["7"]?.title).toMatch(/ headline 7$/);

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

describe("what the recorder records a backtest for", () => {
  it("records a busy token at the importance where its windows fit, and says which", async () => {
    const entry = await recordHeadlineBacktest(
      createRecorder(config, recorderEnv, fixtures.dir),
      config,
      1,
      fixtures.dir,
      { address: TOKEN, symbol: SYMBOL },
      NOW,
    );
    // The five-day-old headline (75) needs a window of its own: the importance rises past it.
    expect(entry).toMatchObject({ mint: TOKEN, minImportance: OLD_NEWS_IMPORTANCE + 5 });
  });

  it("leaves a stablecoin out and keeps the native token", () => {
    const tokens = [{ address: REPORT_USDC }, { address: REPORT_SOL }, { address: TOKEN }];
    expect(backtestTokens(config, tokens).map(({ address }) => address)).toEqual([REPORT_SOL, TOKEN]);
  });
});

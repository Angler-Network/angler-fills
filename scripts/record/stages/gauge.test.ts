import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MANIFEST_FILE } from "@/lib/coingecko/recording/manifest";
import { parseConfig } from "@/lib/config/config";
import { readGauge } from "@/lib/late-gauge/read";
import { reportEnv } from "@/tests/support/report-env";
import { MS_PER_MINUTE } from "@/lib/shared/time";
import { recordGauge } from "./gauge";
import { parseRecorderEnv } from "../env";
import { createRecorder } from "../recorder";

const { fixturesDir } = vi.hoisted(() => ({
  fixturesDir: `${process.env["TMPDIR"] ?? "/tmp"}/fills-record-gauge-${process.pid}`,
}));

vi.mock("@/lib/config/fixtures-dir", () => ({ FIXTURES_DIR: fixturesDir }));
vi.mock("../criteria", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../criteria")>()),
  REQUEST_INTERVAL_MS: 0,
  NEWS_REQUEST_INTERVAL_MS: 0,
  RATE_LIMIT_WAIT_MS: 0,
}));

const OWN = {
  address: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  symbol: "JUP",
  pool: "C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg",
};
const PEERS = [
  {
    address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    symbol: "BONK",
    pool: "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE",
  },
  {
    address: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
    symbol: "WIF",
    pool: "4XtavTkbwQpoTiQWswbyvBF3z4Cj5CjjfGGiDMZFk116",
  },
];
const QUOTE = { address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC" };
const RECORDED_AT = new Date("2026-12-08T13:06:35.188Z");
const ITEM_EVERY_MS = 6 * 60 * MS_PER_MINUTE;
const PRO_HOST = new URL(reportEnv.COINGECKO_PRO_BASE_URL).hostname;
const ANGLER_HOST = new URL(reportEnv.ANGLER_API_BASE_URL).hostname;
const EPOCH_SECONDS = Date.UTC(2026, 0, 1) / 1000;

type Listed = { address: string; symbol: string; pool: string };

function poolsBody(tokens: readonly Listed[]) {
  return {
    data: tokens.map(({ address, symbol, pool }) => ({
      id: `solana_${pool}`,
      type: "pool",
      attributes: {
        address: pool,
        name: `${symbol} / USDC`,
        base_token_price_usd: "1",
        quote_token_price_usd: "1",
        reserve_in_usd: "1000000",
        volume_usd: { h24: "1000" },
      },
      relationships: {
        base_token: { data: { id: `solana_${address}` } },
        quote_token: { data: { id: `solana_${QUOTE.address}` } },
      },
    })),
    included: [...tokens, QUOTE].map(({ address, symbol }) => ({
      id: `solana_${address}`,
      type: "token",
      attributes: { address, symbol, name: symbol, decimals: 6, coingecko_coin_id: symbol.toLowerCase() },
    })),
  };
}

/** One article every six hours, ingested 20 seconds after it was published, as Angler answers a window. */
function newsBody(symbol: string, from: number, to: number) {
  const items = [];
  for (let published = Math.floor(to / ITEM_EVERY_MS) * ITEM_EVERY_MS; published >= from; published -= ITEM_EVERY_MS) {
    items.push({
      id: published / 1000,
      title: `${symbol} news`,
      importance_score: 80,
      coins: [symbol],
      entities: [{ type: "coin", name: symbol, symbol, confidence: 1 }],
      published_at: new Date(published).toISOString(),
      ingested_at: new Date(published + 20_000).toISOString(),
      late: false,
    });
  }
  return { items };
}

/** A price that rises 0.02% a minute, so every past item moved more than the minimum in its hour. */
function candlesBody(before: number, limit: number) {
  const rows = Array.from({ length: limit }, (_, index) => {
    const time = before - index * 60;
    const price = 100 * 1.0002 ** ((time - EPOCH_SECONDS) / 60);
    return [time, price, price, price, price, 1];
  });
  return { data: { attributes: { ohlcv_list: rows } } };
}

function upstream(url: URL): unknown {
  const query = url.searchParams;
  if (url.hostname === ANGLER_HOST) {
    return newsBody(query.get("coin") ?? "", Date.parse(query.get("from") ?? ""), Date.parse(query.get("to") ?? ""));
  }
  if (url.pathname.endsWith("/ohlcv/minute")) {
    return candlesBody(Number(query.get("before_timestamp")), Number(query.get("limit")));
  }
  if (url.pathname.includes(`/tokens/${OWN.address}/pools`)) return poolsBody([OWN]);
  return poolsBody([OWN, ...PEERS]);
}

const recording = parseConfig({
  ...reportEnv,
  COINGECKO_API_KEY: "coingecko-fake-key",
  ANGLER_API_KEY: "angler-fake-key",
});
const demo = parseConfig(reportEnv);
const recorderEnv = parseRecorderEnv(reportEnv);

let anglerStatus = 200;

beforeAll(() => {
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const url = new URL(input);
    if (url.hostname !== PRO_HOST && url.hostname !== ANGLER_HOST) throw new TypeError(`fetch failed: ${url.hostname}`);
    const status = url.hostname === ANGLER_HOST ? anglerStatus : 200;
    return new Response(JSON.stringify(upstream(url)), { status });
  });
});
afterEach(async () => {
  anglerStatus = 200;
  await rm(fixturesDir, { recursive: true, force: true });
});

describe("recordGauge", () => {
  it("records the reads that the demo-mode gauge makes, so the demo card answers ready", async () => {
    await mkdir(fixturesDir, { recursive: true });
    const recorder = createRecorder(recording, recorderEnv, fixturesDir);
    const gauge = await recordGauge(recorder, recording, fixturesDir, [OWN, QUOTE], RECORDED_AT);
    expect(gauge?.tokens).toEqual([{ address: OWN.address, symbol: "JUP", status: "ready" }]);
    await writeFile(
      path.join(fixturesDir, MANIFEST_FILE),
      JSON.stringify({
        recordedAt: RECORDED_AT.toISOString(),
        network: "solana",
        sources: { spot: "coingecko-pro", report: null },
        wallet: null,
        tokens: [],
        pools: [],
        swapTxHashes: [],
        news: null,
        gauge,
      }),
    );

    expect(await readGauge(OWN.address, demo)).toMatchObject({
      status: "ready",
      recorded: true,
      asOf: gauge?.window.to,
      symbol: "JUP",
    });
  });

  it.each([
    ["rate limits it for good", 429],
    ["answers 500", 500],
  ])(
    "stops the recording, instead of recording the gauge as news_unavailable, when Angler %s",
    async (_name, status) => {
      anglerStatus = status;
      await mkdir(fixturesDir, { recursive: true });
      const recorder = createRecorder(recording, recorderEnv, fixturesDir);
      await expect(recordGauge(recorder, recording, fixturesDir, [OWN], RECORDED_AT)).rejects.toThrow(
        new RegExp(`The news of JUP was not read.*\\(${status}\\)`),
      );
    },
  );
});

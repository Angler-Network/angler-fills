import { describe, expect, it, vi } from "vitest";
import type { NewsItem } from "@/lib/angler/news/news";
import type { CoingeckoRequest } from "@/lib/coingecko/request";
import { minuteWindowAround } from "@/lib/coingecko/endpoints/ohlcv";
import { poolCandlesRequest } from "@/lib/coingecko/endpoints/report-requests";
import { requestKey } from "@/lib/coingecko/request";
import { parseConfig } from "@/lib/config/config";
import { ohlcvBody, poolBody, walletTrade } from "@/tests/support/report-fixtures";
import { REPORT_USDC, reportEnv } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";
import { latencySymbols, recordPublicationCandles } from "./latency";
import type { Recorder } from "../recorder";

const config = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake" });
const LISTED = sampleAddress(2);
const POOL = sampleAddress(10);
const SYMBOL = LISTED.slice(0, 4);
const SWAP_TIMESTAMP = Date.UTC(2026, 11, 8, 11, 0, 30) / 1000;

const trade = (token: string, timestamp = SWAP_TIMESTAMP) =>
  walletTrade({ poolAddress: POOL, fromTokenAddress: REPORT_USDC, toTokenAddress: token, timestamp });

function fakeRecorder(): { recorder: Recorder; requests: CoingeckoRequest[] } {
  const requests: CoingeckoRequest[] = [];
  const record = vi.fn(async (request: CoingeckoRequest, schema: { parse: (body: unknown) => unknown }) => {
    requests.push(request);
    const body = request.path.includes("/ohlcv/")
      ? ohlcvBody(190, Number(request.query?.before_timestamp), Number(request.query?.limit))
      : poolBody(POOL, LISTED, REPORT_USDC, "1000000", { [LISTED]: "token-a" });
    return schema.parse(body);
  });
  return { recorder: { record } as unknown as Recorder, requests };
}

function article(id: number, ingestedAt: string, publishedAt: string): NewsItem {
  return {
    id,
    sourceId: undefined,
    title: `${SYMBOL} lists`,
    url: undefined,
    importanceScore: 80,
    coins: [SYMBOL],
    coinEntities: [{ name: SYMBOL, symbol: SYMBOL.toUpperCase(), canonicalId: undefined, confidence: 0.9 }],
    equityEntities: [],
    summary: undefined,
    publishedAt,
    ingestedAt,
    late: false,
  };
}

describe("latencySymbols", () => {
  it("names the tokens of the wallet's swaps that have a listed coin, never a quote asset", async () => {
    const { recorder } = fakeRecorder();
    expect(await latencySymbols(recorder, config, [trade(LISTED)])).toEqual([SYMBOL.toUpperCase()]);
  });
});

describe("recordPublicationCandles", () => {
  const newsBySymbol = new Map([[SYMBOL.toUpperCase(), [article(1, "2026-12-08T10:45:30Z", "2026-12-08T10:44:55Z")]]]);

  it("records the candle request the report reads for the news before a swap", async () => {
    const { recorder, requests } = fakeRecorder();
    const recorded = await recordPublicationCandles(recorder, config, [trade(LISTED)], newsBySymbol);

    expect(recorded).toBe(1);
    const expected = poolCandlesRequest(
      config.coingecko.network,
      { poolAddress: POOL, token: LISTED },
      minuteWindowAround(Date.parse("2026-12-08T10:44:55Z") / 1000, config.marketPriceMaxGapMinutes),
    );
    expect(requests.map(requestKey)).toContain(requestKey(expected));
  });

  it("records no candles for a swap with no news before it", async () => {
    const { recorder, requests } = fakeRecorder();
    const early = trade(LISTED, Date.UTC(2026, 11, 8, 9, 0, 0) / 1000);
    expect(await recordPublicationCandles(recorder, config, [early], newsBySymbol)).toBe(0);
    expect(requests.some((request) => request.path.includes("/ohlcv/"))).toBe(false);
  });
});

import { vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { REPORT_USDC, reportEnv } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";
import { computeSwapCost } from "@/lib/shared/market/swap-cost";
import { minuteStart } from "@/lib/shared/market/market-price";
import { candle, marketData, PARAMS, swap } from "./report-helpers";
import type { Swap } from "@/lib/report/types";
import { ohlcvBody, poolBody } from "./report-fixtures";
import { createReadCache, type ReadCache } from "@/lib/report/ingest/cache/request-cache";

// What the latency tests share: a wallet's swaps on three listed coins and a fake Coingecko and Angler.

// The Coingecko cache is off: each test stubs the network its own way, and an answer kept from the test before would be served to it.
export const config = parseConfig({
  ...reportEnv,
  COINGECKO_CACHE_SECONDS: "0",
  COINGECKO_API_KEY: "fakefakefakefake",
  ANGLER_API_KEY: "fakefakefake",
});
export const WINDOW = { from: "2026-11-09T12:00", to: "2026-12-08T12:00" };
export const SWAP_TIMESTAMP = Date.UTC(2026, 11, 8, 11, 0, 30) / 1000;
export const POOL = sampleAddress(10);
export const LISTED = sampleAddress(2);
export const LOOK_ALIKE = sampleAddress(3);
export const POOL_2 = sampleAddress(11);
export const SYMBOL = LISTED.slice(0, 4);
// Two more listed coins, each in its own pool, for the tests of a wallet with many coins.
export const LISTED_B = sampleAddress(4);
export const POOL_B = sampleAddress(12);
export const SYMBOL_B = LISTED_B.slice(0, 4);
export const LISTED_C = sampleAddress(5);
export const POOL_C = sampleAddress(13);
export const SYMBOL_C = LISTED_C.slice(0, 4);
const LISTED_POOLS: [string, string][] = [
  [LISTED, POOL],
  [LISTED_B, POOL_B],
  [LISTED_C, POOL_C],
];

/** Prices the swap the way the report does: the close of the minute before it is the market price. */
function rowFor(overrides: Partial<Swap> & { timestamp: number }, soldPrice = "1", boughtPrice = "199.5") {
  const before = (close: string) => [candle(minuteStart(overrides.timestamp) - 60, close, close)];
  const market = marketData({
    soldCandles: before(soldPrice),
    boughtCandles: before(boughtPrice),
    solCandles: before("150"),
  });
  return computeSwapCost(swap(overrides), market, PARAMS);
}
export const buy = (token: string, pool: string, timestamp: number) =>
  rowFor({ poolAddress: pool, timestamp, bought: { address: token, amount: "0.5" } });
export const sellOf = (token: string, pool: string, timestamp: number) =>
  rowFor(
    {
      poolAddress: pool,
      timestamp,
      sold: { address: token, amount: "0.5" },
      bought: { address: REPORT_USDC, amount: "96" },
    },
    "199.5",
    "1",
  );

const articleOf = (id: number, symbol: string) => ({
  id,
  title: `${symbol} lists on a big exchange`,
  url: `https://news.example.test/${id}`,
  importance_score: 80,
  coins: [symbol],
  entities: [{ type: "coin", name: symbol, symbol, confidence: 0.9 }],
  published_at: "2026-12-08T10:44:55Z",
  ingested_at: "2026-12-08T10:45:30Z",
  late: false,
});
export const article = articleOf(7, SYMBOL);

/** `news` gets the coin symbol and the cursor of the request, as Angler reads them. */
type Stub = {
  publicationPrice: number | null;
  news: (coin: string, cursor: string | null) => Response;
  candles?: () => Response;
};
const NEWS_BY_COIN: Record<string, ReturnType<typeof articleOf>> = {
  [SYMBOL.toUpperCase()]: article,
  [SYMBOL_B.toUpperCase()]: articleOf(8, SYMBOL_B),
  [SYMBOL_C.toUpperCase()]: articleOf(9, SYMBOL_C),
};
export const okNews = (coin = SYMBOL.toUpperCase()) =>
  new Response(JSON.stringify({ items: [NEWS_BY_COIN[coin] ?? article] }));

export function stubNetwork(stub: Stub) {
  const fetchMock = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.origin === new URL(reportEnv.ANGLER_API_BASE_URL).origin)
      return stub.news(url.searchParams.get("coin") ?? "", url.searchParams.get("cursor"));
    const [before, limit] = [Number(url.searchParams.get("before_timestamp")), Number(url.searchParams.get("limit"))];
    if (url.pathname.includes("/ohlcv/") && stub.candles !== undefined) return stub.candles();
    if (url.pathname.includes("/ohlcv/"))
      return new Response(JSON.stringify(ohlcvBody(stub.publicationPrice, before, limit)));
    const [token, pool] = LISTED_POOLS.find(([, address]) => url.pathname.endsWith(address)) ?? [LOOK_ALIKE, POOL_2];
    const coinIds = Object.fromEntries(LISTED_POOLS.map(([listed], index) => [listed, `token-${index}`]));
    return new Response(JSON.stringify(poolBody(pool, token, REPORT_USDC, "1000000", coinIds)));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export const urlsOf = (fetchMock: ReturnType<typeof stubNetwork>) =>
  fetchMock.mock.calls.map(([url]) => new URL(String(url)));
export const cache = (): ReadCache => createReadCache(1000);

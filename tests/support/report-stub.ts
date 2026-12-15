import { vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { REPORT_SOL, REPORT_USDC, reportEnv } from "@/tests/support/report-env";
import { sampleAddress, sampleSignature } from "@/tests/support/solana-samples";
import {
  ohlcvBody,
  poolBody,
  poolListBody,
  plainMintBody,
  rpcTransactionBody,
  type TradeBody,
  walletTradesBody,
} from "./report-fixtures";

/** The cache is off: each test stubs the network its own way, and an answer kept from the test before would be served to it. */
export const config = parseConfig({
  ...reportEnv,
  COINGECKO_API_KEY: "fakefakefakefake",
  COINGECKO_CACHE_SECONDS: "0",
});
export const WALLET = sampleAddress(1);
export const NOW = new Date("2026-12-08T12:30:00Z");

export const TOKEN = sampleAddress(2);
const TOKEN_2 = sampleAddress(3);
export const POOLS = {
  // base token, quote token, USD price of each, current liquidity. P3 has no candles at all.
  orca: { address: sampleAddress(10), base: TOKEN, quote: REPORT_USDC, prices: [2, 1], reserve: "1000" },
  raydium: { address: sampleAddress(11), base: REPORT_SOL, quote: REPORT_USDC, prices: [150, 1], reserve: "5000000" },
  empty: { address: sampleAddress(12), base: TOKEN_2, quote: REPORT_USDC, prices: [null, null], reserve: null },
};
// The SOL token's pool list: a look-alike pool with a huge reserve and no listed coin, and two SOL / USDC pools.
// Only the best SOL / USDC pool prices the fee, at 150. The other pools answer with a price that would show up in the totals.
export const SOL_POOLS = {
  lookAlike: {
    address: sampleAddress(50),
    base: sampleAddress(60),
    quote: REPORT_SOL,
    reserve: "1900000000",
    price: 1,
  },
  small: { address: sampleAddress(51), base: REPORT_SOL, quote: REPORT_USDC, reserve: "3000000", price: 999 },
  best: { address: sampleAddress(52), base: REPORT_SOL, quote: REPORT_USDC, reserve: "14000000", price: 150 },
};
const TOKEN_SYMBOL = TOKEN.slice(0, 4);
// Angler's answer for the token: one article, ingested half an hour before the swaps.
const NEWS_BODY = {
  items: [
    {
      id: 7,
      title: `${TOKEN_SYMBOL} lists on a big exchange`,
      importance_score: 80,
      coins: [TOKEN_SYMBOL],
      entities: [{ type: "coin", name: TOKEN_SYMBOL, symbol: TOKEN_SYMBOL, confidence: 0.9 }],
      published_at: "2026-12-08T11:29:50Z",
      ingested_at: "2026-12-08T11:30:00Z",
      late: false,
    },
  ],
};
const FEES: Record<string, number> = { [sampleSignature(1)]: 5000, [sampleSignature(3)]: 10_000 };

const trade = (id: string, tx: number, pool: keyof typeof POOLS, side: Partial<TradeBody>): TradeBody => ({
  id,
  tx: sampleSignature(tx),
  pool: POOLS[pool].address,
  dex: pool,
  kind: "buy",
  from: REPORT_USDC,
  to: TOKEN,
  fromAmount: "100",
  toAmount: "49",
  ...side,
});

const PAGES: Record<string, ReturnType<typeof walletTradesBody>> = {
  first: walletTradesBody([trade("t1", 1, "orca", {}), trade("t2", 2, "orca", { anomalous: true })], "page-2"),
  "page-2": walletTradesBody(
    [
      trade("t3", 3, "raydium", { kind: "sell", from: REPORT_SOL, to: REPORT_USDC, fromAmount: "2", toAmount: "295" }),
      trade("t4", 3, "orca", { fromAmount: "50", toAmount: "24" }),
      trade("t5", 5, "empty", { to: TOKEN_2, fromAmount: "10", toAmount: "20" }),
    ],
    null,
  ),
};

export function route(url: URL, init: RequestInit | undefined): unknown {
  if (url.origin === new URL(reportEnv.SOLANA_RPC_URL).origin) {
    const { method, params } = JSON.parse(String(init?.body)) as { method: string; params: [string] };
    return method === "getAccountInfo" ? plainMintBody() : rpcTransactionBody(FEES[params[0]] ?? null);
  }
  if (url.origin === new URL(reportEnv.ANGLER_API_BASE_URL).origin) return NEWS_BODY;
  const query = url.searchParams;
  if (url.pathname.endsWith("/trades")) return PAGES[query.get("cursor") ?? "first"];
  const pool = Object.values(POOLS).find((p) => url.pathname.includes(p.address));
  const window = [Number(query.get("before_timestamp")), Number(query.get("limit"))] as const;
  if (url.pathname.endsWith(`/tokens/${REPORT_SOL}/pools`)) {
    const coinIds = { [REPORT_SOL]: "wrapped-solana", [REPORT_USDC]: "usd-coin" };
    return poolListBody(Object.values(SOL_POOLS), coinIds);
  }
  const solPool = Object.values(SOL_POOLS).find((p) => url.pathname.includes(`/pools/${p.address}/ohlcv/`));
  if (solPool !== undefined) {
    if (query.get("token") !== REPORT_SOL) throw new Error(`SOL candles must ask for the SOL side: ${url}`);
    return ohlcvBody(solPool.price, ...window);
  }
  if (pool === undefined) throw new Error(`unexpected url ${url}`);
  if (url.pathname.includes("/ohlcv/"))
    return ohlcvBody(pool.prices[query.get("token") === "quote" ? 1 : 0] ?? null, ...window);
  return poolBody(pool.address, pool.base, pool.quote, pool.reserve, { [TOKEN]: "token-a" });
}

export function stubNetwork() {
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const body = route(new URL(String(input)), init);
    return new Response(JSON.stringify(body));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

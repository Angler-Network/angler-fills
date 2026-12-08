import { afterEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config";
import { Money } from "@/lib/money";
import { REPORT_SOL, REPORT_USDC, reportEnv } from "@/lib/test/report-env";
import { sampleAddress, sampleSignature } from "@/lib/test/solana-samples";
import { buildWalletReport } from "./build-report";
import { walletReportSchema } from "./report-schema";
import {
  ohlcvBody,
  poolBody,
  poolListBody,
  rpcTransactionBody,
  type TradeBody,
  walletTradesBody,
} from "./test-fixtures";

const config = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake" });
const WALLET = sampleAddress(1);
const NOW = new Date("2026-12-08T12:30:00Z");

const TOKEN = sampleAddress(2);
const TOKEN_2 = sampleAddress(3);
const POOLS = {
  // base token, quote token, USD price of each, current liquidity. P3 has no candles at all.
  orca: { address: sampleAddress(10), base: TOKEN, quote: REPORT_USDC, prices: [2, 1], reserve: "1000" },
  raydium: { address: sampleAddress(11), base: REPORT_SOL, quote: REPORT_USDC, prices: [150, 1], reserve: "5000000" },
  empty: { address: sampleAddress(12), base: TOKEN_2, quote: REPORT_USDC, prices: [null, null], reserve: null },
};
// The SOL token's pool list: a look-alike pool with a huge reserve and no listed coin, and two SOL / USDC pools.
// Only the best SOL / USDC pool prices the fee, at 150. The other pools answer with a price that would show up in the totals.
const SOL_POOLS = {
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
      title: "AAA lists on a big exchange",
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

function route(url: URL, init: RequestInit | undefined): unknown {
  if (url.origin === new URL(reportEnv.SOLANA_RPC_URL).origin) {
    const [signature] = JSON.parse(String(init?.body)).params as [string];
    return rpcTransactionBody(FEES[signature] ?? null);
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

function stubNetwork() {
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const body = route(new URL(String(input)), init);
    return new Response(JSON.stringify(body));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("buildWalletReport", () => {
  it("reads every page, prices each swap against the market and sums the rows into the totals", async () => {
    const fetchMock = stubNetwork();
    const report = walletReportSchema.parse(await buildWalletReport(WALLET, config, NOW));

    expect(report.counts).toEqual({ tradesRead: 5, swaps: 4, truncated: false });
    expect(report.totals.excludedAnomalous).toBe(1);
    expect(report.rows.map((row) => row.status)).toEqual(["priced", "priced", "priced", "no_market_price"]);

    const priced = report.rows.flatMap((row) => (row.status === "priced" ? [row] : []));
    // price cost + fee: 100 - 49 x 2 + 5000 lamports at 150 | 2 x 150 - 295 + 10000 lamports at 150 | 50 - 24 x 2 + no fee
    expect(priced.map((row) => row.totalCost)).toEqual(["2.00075", "5.0015", "2"]);
    const sum = priced.reduce((total, row) => total.plus(row.totalCost), new Money(0));
    expect(report.totals.overall.totalCost).toBe(sum.toFixed());
    expect(report.totals.overall).toMatchObject({
      swaps: 3,
      totalCost: "9.00225",
      valueIn: "450",
      networkFee: "0.00225",
    });
    expect(report.totals.swapsWithoutNetworkFee).toBe(0);
    expect(report.totals.byVenue.map((v) => [v.key, v.totalCost])).toEqual([
      ["raydium", "5.0015"],
      ["orca", "4.00075"],
    ]);
    expect(report.totals.byToken.map((t) => t.key)).toEqual([REPORT_USDC, TOKEN]);

    expect(priced.map((row) => row.thinLiquidity.flagged)).toEqual([true, false, true]);
    expect(report.totals.swapsWithoutMarketPrice).toBe(1);
    expect(report.rows[3]).toMatchObject({ status: "no_market_price", missing: ["sold_token", "bought_token"] });

    const wallet = fetchMock.mock.calls
      .map(([url]) => new URL(String(url)))
      .filter((u) => u.pathname.endsWith("/trades"));
    expect(wallet.map((u) => u.searchParams.get("cursor"))).toEqual([null, "page-2"]);
    expect(wallet[0]?.searchParams.get("include_anomalous")).toBe("true");
    expect(wallet[0]?.searchParams.get("per_page")).toBe("100");
  });

  it("adds the fee of a split route once, shows its true lamports on every leg and reads each pool once", async () => {
    const fetchMock = stubNetwork();
    const report = await buildWalletReport(WALLET, config, NOW);
    const feeOf = (index: number) => {
      const row = report.rows[index];
      return row?.status === "priced" ? row.networkFee : undefined;
    };
    expect(feeOf(1)).toMatchObject({
      status: "priced",
      lamports: "10000",
      solPool: { address: SOL_POOLS.best.address },
    });
    expect(feeOf(2)).toEqual({ status: "counted_on_another_swap", lamports: "10000" });
    const coingeckoUrls = fetchMock.mock.calls
      .map(([url]) => String(url))
      .filter((url) => !url.startsWith(new URL(reportEnv.SOLANA_RPC_URL).origin));
    expect(new Set(coingeckoUrls).size).toBe(coingeckoUrls.length);
    const poolReads = fetchMock.mock.calls.filter(([url]) =>
      new URL(String(url)).pathname.endsWith(POOLS.orca.address),
    );
    expect(poolReads).toHaveLength(1);
  });

  it("reads the SOL pool list once, prices every fee from the chosen pool and names that pool in the sources", async () => {
    const fetchMock = stubNetwork();
    const report = await buildWalletReport(WALLET, config, NOW);
    const urls = fetchMock.mock.calls.map(([url]) => new URL(String(url)));
    expect(urls.filter((u) => u.pathname.endsWith(`/tokens/${REPORT_SOL}/pools`))).toHaveLength(1);
    const feeCandles = urls.filter((u) => u.pathname.includes("/ohlcv/") && u.searchParams.get("token") === REPORT_SOL);
    expect(feeCandles.length).toBeGreaterThan(0);
    expect(feeCandles.every((u) => u.pathname.includes(`/pools/${SOL_POOLS.best.address}/`))).toBe(true);
    expect(report.totals.overall.networkFee).toBe("0.00225");
    expect(report.sources.solPrice.endpoint).toContain(SOL_POOLS.best.address);
  });

  describe("when the best SOL pool has no candle within the gap", () => {
    const withoutBestCandles = (fetchMock: ReturnType<typeof stubNetwork>) =>
      fetchMock.mockImplementation(async (input, init) => {
        const url = new URL(String(input));
        const isBestCandles =
          url.pathname.includes(`/pools/${SOL_POOLS.best.address}/ohlcv/`) &&
          url.searchParams.get("token") === REPORT_SOL;
        const body = isBestCandles
          ? ohlcvBody(null, Number(url.searchParams.get("before_timestamp")), Number(url.searchParams.get("limit")))
          : route(url, init);
        return new Response(JSON.stringify(body));
      });

    it("prices the fee from the next qualifying pool, and the row and the sources name it", async () => {
      const fetchMock = stubNetwork();
      withoutBestCandles(fetchMock);
      const report = await buildWalletReport(WALLET, config, NOW);

      const row = report.rows[1];
      expect(row?.status === "priced" ? row.networkFee : undefined).toMatchObject({
        status: "priced",
        lamports: "10000",
        solPool: { address: SOL_POOLS.small.address },
        usd: "0.00999",
      });
      expect(report.rows.map((r) => r.status)).toEqual(["priced", "priced", "priced", "no_market_price"]);
      expect(report.totals.overall.networkFee).toBe("0.014985");
      expect(report.sources.solPrice.endpoint).toContain(SOL_POOLS.small.address);

      const feeCandles = fetchMock.mock.calls
        .map(([url]) => new URL(String(url)))
        .filter((u) => u.pathname.includes("/ohlcv/") && u.searchParams.get("token") === REPORT_SOL);
      const readFrom = (address: string) => feeCandles.some((u) => u.pathname.includes(`/pools/${address}/`));
      expect([SOL_POOLS.best, SOL_POOLS.small, SOL_POOLS.lookAlike].map((p) => readFrom(p.address))).toEqual([
        true,
        true,
        false,
      ]);
    });

    it("stops after SOL_FEE_POOL_FALLBACKS pools", async () => {
      const fetchMock = stubNetwork();
      withoutBestCandles(fetchMock);
      const oneOnly = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake", SOL_FEE_POOL_FALLBACKS: "1" });
      const report = await buildWalletReport(WALLET, oneOnly, NOW);
      expect(report.rows[0]).toMatchObject({ status: "no_market_price", missing: ["sol"] });
      const small = fetchMock.mock.calls.filter(([url]) => String(url).includes(`/pools/${SOL_POOLS.small.address}/`));
      expect(small).toHaveLength(0);
    });
  });

  it("leaves the swaps with a fee without a market price when no SOL pool qualifies", async () => {
    const fetchMock = stubNetwork();
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith(`/tokens/${REPORT_SOL}/pools`)) {
        return new Response(JSON.stringify(poolListBody([SOL_POOLS.lookAlike], { [REPORT_SOL]: "wrapped-solana" })));
      }
      return new Response(JSON.stringify(route(url, init)));
    });
    const report = await buildWalletReport(WALLET, config, NOW);
    expect(report.rows.map((row) => row.status)).toEqual([
      "no_market_price",
      "no_market_price",
      "no_market_price",
      "no_market_price",
    ]);
    expect(report.rows[0]).toMatchObject({ missing: ["sol"] });
    expect(report.sources.solPrice.endpoint).toBe(`/onchain/networks/solana/tokens/${REPORT_SOL}/pools`);
  });

  it("keeps a swap whose transaction cannot be read, with the fee shown as unavailable", async () => {
    const fetchMock = stubNetwork();
    fetchMock.mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      if (url.origin === new URL(reportEnv.SOLANA_RPC_URL).origin) return new Response("{}", { status: 500 });
      return new Response(JSON.stringify(route(url, init)));
    });
    const degraded = await buildWalletReport(WALLET, config, NOW);
    expect(degraded.totals.swapsWithoutNetworkFee).toBe(3);
    expect(degraded.totals.overall.networkFee).toBe("0");
    expect(degraded.totals.overall.totalCost).toBe("9");
  });

  describe("latency", () => {
    it("is unavailable, and the report still builds, without an Angler key", async () => {
      stubNetwork();
      const report = walletReportSchema.parse(await buildWalletReport(WALLET, config, NOW));
      expect(report.latency).toEqual({ status: "unavailable", reason: "no_angler_key" });
      expect(report.sources.news.provider).toBe("angler");
    });

    it("joins the article to each swap of the listed token and lists every other swap", async () => {
      const fetchMock = stubNetwork();
      const withNews = parseConfig({
        ...reportEnv,
        COINGECKO_API_KEY: "fakefakefakefake",
        ANGLER_API_KEY: "fakefakefake",
      });
      const report = walletReportSchema.parse(await buildWalletReport(WALLET, withNews, NOW));

      expect(report.latency.status).toBe("ready");
      if (report.latency.status !== "ready") return;
      // t1 and t4 buy the listed token, t3 swaps two quote assets, t5 has no market price.
      expect(report.latency.swaps.map((entry) => entry.status)).toEqual([
        "matched",
        "quote_swap",
        "matched",
        "swap_not_priced",
      ]);
      // 100 USDC for 49 tokens priced $2 at publication: 100 - 49 x 2. The same for 50 USDC and 24 tokens: 50 - 24 x 2.
      expect(report.latency.swaps.flatMap((entry) => (entry.status === "matched" ? [entry.delayCostUsd] : []))).toEqual(
        ["2", "2"],
      );
      expect(report.latency.totals).toMatchObject({
        swapsWithNews: 2,
        totalDelayCostUsd: "4",
        medianDelaySeconds: "1830",
      });
      const news = fetchMock.mock.calls.filter(([url]) => new URL(String(url)).pathname.endsWith("/v1/news"));
      expect(news).toHaveLength(1);
    });
  });
});

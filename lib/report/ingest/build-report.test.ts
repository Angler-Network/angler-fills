import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { Money } from "@/lib/shared/money";
import { REPORT_SOL, REPORT_USDC, reportEnv } from "@/tests/support/report-env";
import { buildWalletReport } from "./build-report";
import { walletReportSchema } from "../schema/report-schema";
import { config, NOW, POOLS, route, SOL_POOLS, stubNetwork, TOKEN, WALLET } from "@/tests/support/report-stub";
import { ohlcvBody, poolListBody } from "@/tests/support/report-fixtures";

afterEach(() => vi.unstubAllGlobals());
// The fee cache lives in the module of the fee reader: a test of unreadable fees needs a module that has read none.
beforeEach(() => vi.resetModules());

async function freshBuildWalletReport() {
  return (await import("./build-report")).buildWalletReport;
}

describe("buildWalletReport", () => {
  it("reads every page, prices each swap against the market and sums the rows into the totals", async () => {
    const fetchMock = stubNetwork();
    const report = walletReportSchema.parse(await buildWalletReport(WALLET, config, NOW));

    expect(report.counts).toMatchObject({ tradesRead: 5, swaps: 4, truncated: false });
    // Coingecko names the pool tokens by the first 4 characters of the address here: those are the symbols the report shows.
    expect(report.tokenSymbols[TOKEN]).toBe(TOKEN.slice(0, 4));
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
      if (url.origin === new URL(reportEnv.SOLANA_RPC_URL).origin && String(init?.body).includes("getTransaction")) {
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: null }));
      }
      return new Response(JSON.stringify(route(url, init)));
    });
    const degraded = await (await freshBuildWalletReport())(WALLET, config, NOW);
    expect(degraded.totals.swapsWithoutNetworkFee).toBe(3);
    expect(degraded.totals.swapsNetworkFeeRpcLimited).toBe(0);
    expect(degraded.totals.overall.networkFee).toBe("0");
    expect(degraded.totals.overall.totalCost).toBe("9");
  });

  it("counts the swaps whose fee the RPC limited, and reads them on the next report", async () => {
    const fetchMock = stubNetwork();
    const answer = fetchMock.getMockImplementation() as (input: string, init?: RequestInit) => Promise<Response>;
    let limited = true;
    fetchMock.mockImplementation(async (input, init) =>
      limited &&
      new URL(String(input)).origin === new URL(reportEnv.SOLANA_RPC_URL).origin &&
      String(init?.body).includes("getTransaction")
        ? new Response("{}", { status: 429 })
        : answer(String(input), init),
    );
    const build = await freshBuildWalletReport();

    const first = await build(WALLET, config, NOW);
    expect(first.totals).toMatchObject({ swapsNetworkFeeRpcLimited: 3, transactionsNetworkFeeRpcLimited: 3 });
    // Each of the 3 transactions is tried at most 1 + retries times: a limited RPC is not hit by more.
    const feeCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        new URL(String(url)).origin === new URL(reportEnv.SOLANA_RPC_URL).origin &&
        String(init?.body).includes("getTransaction"),
    );
    expect(feeCalls.length).toBeLessThanOrEqual(3 * (1 + config.solanaRpc.retries));
    expect(first.totals.overall.networkFee).toBe("0");
    const fees = first.rows.flatMap((row) => (row.status === "priced" ? [row.networkFee] : []));
    expect(fees).toEqual(Array(3).fill({ status: "unavailable", reason: "rpc_limited" }));

    limited = false;
    const second = await build(WALLET, config, NOW);
    expect(second.totals.swapsNetworkFeeRpcLimited).toBe(0);
    expect(second.totals.overall.networkFee).toBe("0.00225");
  });

  it("leaves the swaps of a token whose mint the RPC did not serve out of every total, and prices them on the next report", async () => {
    const fetchMock = stubNetwork();
    const answer = fetchMock.getMockImplementation() as (input: string, init?: RequestInit) => Promise<Response>;
    let limited = true;
    fetchMock.mockImplementation(async (input, init) =>
      limited &&
      new URL(String(input)).origin === new URL(reportEnv.SOLANA_RPC_URL).origin &&
      String(init?.body).includes("getAccountInfo") &&
      String(init?.body).includes(TOKEN)
        ? new Response("{}", { status: 429 })
        : answer(String(input), init),
    );
    const build = await freshBuildWalletReport();

    const first = walletReportSchema.parse(await build(WALLET, config, NOW));
    expect(first.rows.map((row) => row.status)).toEqual([
      "multiplier_not_read",
      "priced",
      "multiplier_not_read",
      "no_market_price",
    ]);
    expect(first.rows[0]).toMatchObject({ mints: [TOKEN] });
    expect(first.totals).toMatchObject({ swapsMultiplierNotRead: 2, mintsMultiplierNotRead: 1 });
    expect(first.totals.overall.swaps).toBe(1);
    expect(first.totals.byToken.map((item) => item.key)).toEqual([REPORT_USDC]);

    limited = false;
    const second = walletReportSchema.parse(await build(WALLET, config, NOW));
    expect(second.rows.map((row) => row.status)).toEqual(["priced", "priced", "priced", "no_market_price"]);
    expect(second.totals.swapsMultiplierNotRead).toBe(0);
  });
});

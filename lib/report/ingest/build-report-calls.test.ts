import { afterEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { REPORT_USDC, reportEnv } from "@/tests/support/report-env";
import { sampleSignature } from "@/tests/support/solana-samples";
import { buildWalletReport } from "./build-report";
import { walletReportSchema } from "../schema/report-schema";
import { config, NOW, POOLS, stubNetwork, TOKEN, WALLET } from "@/tests/support/report-stub";
import { walletTradesBody } from "@/tests/support/report-fixtures";

afterEach(() => vi.unstubAllGlobals());

describe("Coingecko calls", () => {
  const coingeckoCalls = (fetchMock: ReturnType<typeof stubNetwork>) =>
    fetchMock.mock.calls
      .map(([url]) => new URL(String(url)))
      .filter((url) => url.origin === new URL(reportEnv.COINGECKO_PRO_BASE_URL).origin);

  it("counts every call it sent in the report", async () => {
    const fetchMock = stubNetwork();
    const report = await buildWalletReport(WALLET, config, NOW);
    expect(report.counts.coingeckoCalls).toBe(coingeckoCalls(fetchMock).length);
  });

  it("reads the candles of a pool once for all its swaps that one window covers, and prices each of them", async () => {
    const fetchMock = stubNetwork();
    const answer = fetchMock.getMockImplementation() as (input: string, init?: RequestInit) => Promise<Response>;
    // 12 swaps in one pool, 30 minutes apart (5.5 hours): per swap that was 24 candle calls.
    const trades = Array.from({ length: 12 }, (_, index) => ({
      id: `s${index}`,
      tx: sampleSignature(100 + index),
      pool: POOLS.orca.address,
      dex: "orca",
      kind: "buy" as const,
      from: REPORT_USDC,
      to: TOKEN,
      fromAmount: "100",
      toAmount: "49",
      time: new Date(Date.UTC(2026, 11, 8, 6, 0, 0) + index * 30 * 60_000).toISOString(),
    }));
    fetchMock.mockImplementation(async (input, init) =>
      new URL(String(input)).pathname.endsWith("/trades")
        ? new Response(JSON.stringify(walletTradesBody(trades, null)))
        : answer(String(input), init),
    );
    const report = await buildWalletReport(WALLET, config, NOW);

    const candleCalls = coingeckoCalls(fetchMock).filter(
      (url) => url.pathname.includes(POOLS.orca.address) && url.pathname.includes("/ohlcv/"),
    );
    expect(candleCalls.map((url) => url.searchParams.get("token")).sort()).toEqual(["base", "quote"]);
    expect(report.rows.map((row) => row.status)).toEqual(Array(12).fill("priced"));
  });

  it("lists the swaps it has no calls left for as not read, leaves them out of the totals and says how many", async () => {
    const fetchMock = stubNetwork();
    const tight = parseConfig({
      ...reportEnv,
      COINGECKO_API_KEY: "fakefakefakefake",
      REPORT_MAX_COINGECKO_CALLS: "4",
    });
    const report = walletReportSchema.parse(await buildWalletReport(WALLET, tight, NOW));

    expect(coingeckoCalls(fetchMock)).toHaveLength(4);
    expect(report.counts.coingeckoCalls).toBe(4);
    const cut = report.rows.filter((row) => row.status === "budget_exhausted");
    expect(cut.length).toBeGreaterThan(0);
    expect(report.totals.swapsBudgetExhausted).toBe(cut.length);
    expect(report.totals.overall.swaps).toBe(report.rows.filter((row) => row.status === "priced").length);
  });
});

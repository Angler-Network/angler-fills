import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config";
import { reportEnv } from "@/lib/test/report-env";
import type { WalletReport } from "./report-schema";

const ready = (unreadCoins: unknown[]) => ({ status: "ready", news: { unreadCoins } });
const complete = (wallet: string) =>
  ({ wallet, totals: { transactionsNetworkFeeRpcLimited: 0 }, latency: ready([]) }) as unknown as WalletReport;
const limitedFees = (wallet: string) =>
  ({ wallet, totals: { transactionsNetworkFeeRpcLimited: 2 }, latency: ready([]) }) as unknown as WalletReport;
const unreadNews = (wallet: string) =>
  ({
    wallet,
    totals: { transactionsNetworkFeeRpcLimited: 0 },
    latency: ready([{ symbol: "AAA", reason: "failed" }]),
  }) as unknown as WalletReport;

vi.mock("./build-report", () => ({ buildWalletReport: vi.fn(async (wallet: string) => complete(wallet)) }));

const configWith = (cacheSeconds: number, limitedSeconds = 15) =>
  parseConfig({
    ...reportEnv,
    COINGECKO_API_KEY: "fake-key",
    COINGECKO_CACHE_SECONDS: String(cacheSeconds),
    REPORT_LIMITED_CACHE_SECONDS: String(limitedSeconds),
  });

async function load() {
  vi.resetModules();
  const { cachedWalletReport } = await import("./report-cache");
  const { buildWalletReport } = await import("./build-report");
  return { cachedWalletReport, build: vi.mocked(buildWalletReport) };
}

beforeEach(() => vi.clearAllMocks());

describe("cachedWalletReport", () => {
  it.each([
    { cacheSeconds: 60, builds: 1 },
    { cacheSeconds: 0, builds: 2 },
  ])("builds the report $builds time(s) for two reads with a cache of $cacheSeconds seconds", async (row) => {
    const { cachedWalletReport, build } = await load();
    const config = configWith(row.cacheSeconds);
    await cachedWalletReport("w", config);
    await cachedWalletReport("w", config);
    expect(build).toHaveBeenCalledTimes(row.builds);
  });

  it.each([
    { what: "limited fees", build: limitedFees, limitedSeconds: 15, builds: 1 },
    { what: "limited fees", build: limitedFees, limitedSeconds: 0, builds: 2 },
    { what: "unread news", build: unreadNews, limitedSeconds: 15, builds: 1 },
    { what: "unread news", build: unreadNews, limitedSeconds: 0, builds: 2 },
  ])(
    "builds a report with $what $builds time(s) for two reads with a limited cache of $limitedSeconds seconds",
    async (row) => {
      const { cachedWalletReport, build } = await load();
      const config = configWith(60, row.limitedSeconds);
      build.mockImplementation(async (wallet) => row.build(wallet));
      await cachedWalletReport("w", config);
      await cachedWalletReport("w", config);
      expect(build).toHaveBeenCalledTimes(row.builds);
    },
  );
});

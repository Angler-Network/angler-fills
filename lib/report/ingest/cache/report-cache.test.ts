import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { REPORT_CACHE_KEY } from "./report-cache-key";
import type { WalletReport } from "../../schema/report-schema";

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

vi.mock("../build-report", () => ({ buildWalletReport: vi.fn(async (wallet: string) => complete(wallet)) }));

const configWith = (cacheSeconds: number, limitedSeconds = 15, fillRounds = 0) =>
  parseConfig({
    ...reportEnv,
    COINGECKO_API_KEY: "fake-key",
    COINGECKO_CACHE_SECONDS: String(cacheSeconds),
    REPORT_LIMITED_CACHE_SECONDS: String(limitedSeconds),
    REPORT_FEE_FILL_ROUNDS: String(fillRounds),
  });

async function load() {
  vi.resetModules();
  Reflect.deleteProperty(globalThis, REPORT_CACHE_KEY);
  const { cachedWalletReport } = await import("./report-cache");
  const { isFillingFees } = await import("../solana/fee-fill");
  const { buildWalletReport } = await import("../build-report");
  return { cachedWalletReport, isFillingFees, build: vi.mocked(buildWalletReport) };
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

describe("the background read of the missing fees", () => {
  it("builds the report again until the fees are in, keeps it cached meanwhile, and serves the whole one without a new build", async () => {
    const { cachedWalletReport, isFillingFees, build } = await load();
    const config = configWith(60, 15, 5);
    build
      .mockImplementationOnce(async (wallet) => limitedFees(wallet))
      .mockImplementationOnce(async (wallet) => limitedFees(wallet))
      .mockImplementation(async (wallet) => complete(wallet));

    expect((await cachedWalletReport("w", config)).totals.transactionsNetworkFeeRpcLimited).toBe(2);
    await vi.waitFor(() => expect(isFillingFees("w")).toBe(false));
    expect(build).toHaveBeenCalledTimes(3);
    expect((await cachedWalletReport("w", config)).totals.transactionsNetworkFeeRpcLimited).toBe(0);
    expect(build).toHaveBeenCalledTimes(3);
  });

  it("stops when two rounds in a row read nothing new, and after the rounds it was given", async () => {
    const { cachedWalletReport, isFillingFees, build } = await load();
    build.mockImplementation(async (wallet) => limitedFees(wallet));
    await cachedWalletReport("w", configWith(60, 15, 8));
    await vi.waitFor(() => expect(isFillingFees("w")).toBe(false));
    expect(build).toHaveBeenCalledTimes(3);

    build.mockClear();
    await cachedWalletReport("other", configWith(60, 15, 1));
    await vi.waitFor(() => expect(isFillingFees("other")).toBe(false));
    expect(build).toHaveBeenCalledTimes(2);
  });
});

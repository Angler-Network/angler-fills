import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config";
import { reportEnv } from "@/lib/test/report-env";
import type { WalletReport } from "./report-schema";

const complete = (wallet: string) => ({ wallet, totals: { swapsNetworkFeeRpcLimited: 0 } }) as WalletReport;
const incomplete = (wallet: string) => ({ wallet, totals: { swapsNetworkFeeRpcLimited: 2 } }) as WalletReport;

vi.mock("./build-report", () => ({ buildWalletReport: vi.fn(async (wallet: string) => complete(wallet)) }));

const configWith = (cacheSeconds: number) =>
  parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fake-key", COINGECKO_CACHE_SECONDS: String(cacheSeconds) });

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

  it("builds a report again when the RPC limited some fees, so a reload can read the rest", async () => {
    const { cachedWalletReport, build } = await load();
    const config = configWith(60);
    build.mockImplementationOnce(async (wallet) => incomplete(wallet));
    await expect(cachedWalletReport("w", config)).resolves.toMatchObject({ totals: { swapsNetworkFeeRpcLimited: 2 } });
    await expect(cachedWalletReport("w", config)).resolves.toMatchObject({ totals: { swapsNetworkFeeRpcLimited: 0 } });
    await cachedWalletReport("w", config);
    expect(build).toHaveBeenCalledTimes(2);
  });
});

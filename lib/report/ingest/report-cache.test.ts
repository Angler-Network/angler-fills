import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config";
import { reportEnv } from "@/lib/test/report-env";
import type { WalletReport } from "./report-schema";

vi.mock("./build-report", () => ({ buildWalletReport: vi.fn(async (wallet: string) => ({ wallet }) as WalletReport) }));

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
});

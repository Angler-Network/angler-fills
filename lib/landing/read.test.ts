import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config";
import { reportEnv } from "@/lib/test/report-env";

const mocks = vi.hoisted(() => ({ backtest: vi.fn(), prices: vi.fn(), pool: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/headline/ingest/backtest-cache", () => ({ cachedBacktest: mocks.backtest }));
vi.mock("@/lib/pretrade/market", () => ({ readTradePrices: mocks.prices, readMainPool: mocks.pool }));
vi.mock("@/lib/coingecko/manifest", () => ({
  readDemoWallet: () => Promise.resolve(null),
  readExampleResults: () => Promise.resolve([]),
}));
vi.mock("@/lib/report/ingest/report-cache", () => ({ cachedWalletReport: vi.fn(), hasCachedReport: () => false }));
vi.mock("./markets", () => ({ readMarkets: () => Promise.resolve({ rows: [], provenance: null }) }));
vi.mock("./featured", async () => ({
  featuredRule: (await import("./default-rule")).defaultRule,
}));
vi.mock("./featured-rule", () => ({ featureOf: () => ({ kind: "plain" }) }));
vi.mock("./figures", () => ({
  findingOf: (response: { label: string }) => ({ label: response.label }),
  poolShareOf: () => null,
  auditOf: () => null,
  auditOfExample: () => null,
}));

import { readLanding } from "./read";

const config = parseConfig(reportEnv);
const CACHE_MS = Number(reportEnv.COINGECKO_CACHE_SECONDS) * 1000;

const labelOf = (landing: Awaited<ReturnType<typeof readLanding>>) =>
  (landing.feature?.finding as unknown as { label: string } | undefined)?.label;

beforeEach(() => {
  vi.useFakeTimers();
  mocks.prices.mockResolvedValue({ solPriceUsd: "58" });
  mocks.pool.mockResolvedValue({ pool: null });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("readLanding", () => {
  it("serves the last landing at once when it expired, and reads the next one in the background", async () => {
    let finish: (value: { label: string }) => void = () => undefined;
    mocks.backtest
      .mockResolvedValueOnce({ label: "first" })
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));

    expect(labelOf(await readLanding(config))).toBe("first");
    vi.advanceTimersByTime(CACHE_MS + 1);

    // The second read is still running: the visitor gets the first landing, not a wait.
    expect(labelOf(await readLanding(config))).toBe("first");
    expect(mocks.backtest).toHaveBeenCalledTimes(2);

    finish({ label: "second" });
    await vi.waitFor(async () => expect(labelOf(await readLanding(config))).toBe("second"));
  });
});

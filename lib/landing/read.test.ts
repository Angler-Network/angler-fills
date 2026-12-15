import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";

const mocks = vi.hoisted(() => ({ backtest: vi.fn(), prices: vi.fn(), pool: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/headline/ingest/backtest/backtest-cache", () => ({ cachedBacktest: mocks.backtest }));
vi.mock("@/lib/pretrade/market", () => ({ readTradePrices: mocks.prices, readMainPool: mocks.pool }));
vi.mock("@/lib/coingecko/recording/manifest", () => ({
  readDemoWallet: () => Promise.resolve(null),
  readExampleResults: () => Promise.resolve([]),
}));
vi.mock("@/lib/report/ingest/cache/report-cache", () => ({
  cachedWalletReport: vi.fn(),
  hasCachedReport: () => false,
}));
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

// Live mode: demo mode builds its first landing in place.
const config = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fake-coingecko" });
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
  it("never waits on a build: the page without figures first, then the last landing while the next one is read", async () => {
    let finish: (value: { label: string }) => void = () => undefined;
    mocks.backtest
      .mockResolvedValueOnce({ label: "first" })
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));

    // Nothing was built yet: the visit gets the cards without figures, and the build starts in the background.
    const cold = await readLanding(config);
    expect(cold.feature).toBeNull();
    expect(cold.markets.rows).toEqual([]);
    // It says the figures are being read, not that there are none.
    expect(cold.reading).toBe(true);
    await vi.waitFor(async () => expect(labelOf(await readLanding(config))).toBe("first"));
    expect((await readLanding(config)).reading).toBe(false);

    vi.advanceTimersByTime(CACHE_MS + 1);
    // The second build is still running: the visitor gets the first landing, not a wait.
    expect(labelOf(await readLanding(config))).toBe("first");
    await vi.waitFor(() => expect(mocks.backtest).toHaveBeenCalledTimes(2));

    finish({ label: "second" });
    await vi.waitFor(async () => expect(labelOf(await readLanding(config))).toBe("second"));
  });
});

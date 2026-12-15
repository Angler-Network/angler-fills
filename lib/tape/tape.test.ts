import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";

const mocks = vi.hoisted(() => ({ pools: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/coingecko/endpoints/token-pools", () => ({ tokenPools: mocks.pools }));
vi.mock("@/lib/headline/ingest/news-profile", () => ({ offeredTokens: () => Promise.resolve([]) }));
vi.mock("@/lib/spot/pools/main-pool", () => ({ mainPool: (pools: { price: string }[]) => ({ pool: pools[0] }) }));
vi.mock("@/lib/spot/pools/pools", () => ({
  tokenPriceUsd: (pool: { price: string }) => pool.price,
  tokenSide: () => "base",
}));

import { readTape } from "./tape";

// Live mode: demo mode reads its first tape in place.
const config = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fake-coingecko" });
const CACHE_MS = Number(reportEnv.COINGECKO_CACHE_SECONDS) * 1000;
const pool = (price: string) => [{ price, baseToken: { symbol: "SOL" }, priceChangeH24Percent: null }];
const priceOf = (tape: Awaited<ReturnType<typeof readTape>>) => tape.items[0]?.priceUsd;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("readTape", () => {
  it("never makes a page wait: no tape before the first read, then the last tape while the next one is read", async () => {
    let finish: (value: unknown) => void = () => undefined;
    mocks.pools
      .mockResolvedValueOnce(pool("150"))
      .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));

    expect(await readTape(config)).toEqual({ items: [], provenance: null });
    await vi.waitFor(async () => expect(priceOf(await readTape(config))).toBe("150"));

    vi.advanceTimersByTime(CACHE_MS + 1);
    // The second read is still running: the page gets the first tape at once.
    expect(priceOf(await readTape(config))).toBe("150");
    await vi.waitFor(() => expect(mocks.pools).toHaveBeenCalledTimes(2));

    finish(pool("151"));
    await vi.waitFor(async () => expect(priceOf(await readTape(config))).toBe("151"));
  });
});

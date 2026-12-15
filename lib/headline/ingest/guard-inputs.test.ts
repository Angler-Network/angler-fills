import { beforeEach, describe, expect, it, vi } from "vitest";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { SiteLimitError } from "@/lib/coingecko/site-limit";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";

const mocks = vi.hoisted(() => ({ prices: vi.fn(), pool: vi.fn(), pools: vi.fn() }));
vi.mock("@/lib/coingecko/endpoints/token-price", () => ({ getTokenPrices: mocks.prices }));
vi.mock("@/lib/coingecko/endpoints/token-pools", () => ({ tokenPools: mocks.pools }));
vi.mock("@/lib/pretrade/market", () => ({ readMainPool: mocks.pool }));

import { readGuardInputs } from "./guard-inputs";

const config = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake" });
const MAIN = {
  provenance: {
    source: "token pools",
    endpoint: "/x",
    readAt: "2026-12-08T12:00:00.000Z",
    mode: "live",
    cacheSeconds: 60,
  },
};

beforeEach(() => {
  mocks.prices.mockReset();
  mocks.pool.mockReset().mockResolvedValue(MAIN);
  mocks.pools.mockReset().mockResolvedValue([]);
});

describe("readGuardInputs", () => {
  it("leaves a refusal by the site-wide limit to the route, does not keep it, and reads again on the next poll", async () => {
    const token = sampleAddress(41);
    mocks.prices.mockRejectedValueOnce(new SiteLimitError("/x", 12)).mockResolvedValueOnce({});
    await expect(readGuardInputs(token, config)).rejects.toBeInstanceOf(SiteLimitError);
    await expect(readGuardInputs(token, config)).resolves.toMatchObject({ payPriceUsd: null });
    expect(mocks.prices).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["a rate limit of the provider", new CoingeckoError("rate_limit", "/x", "slow down", 429), "rejects"],
    ["a server error of the provider", new CoingeckoError("http", "/x", "boom", 500), "resolves"],
  ])("with %s the guard %s", async (_name, error, outcome) => {
    mocks.prices.mockRejectedValueOnce(error);
    const read = readGuardInputs(sampleAddress(outcome === "rejects" ? 42 : 43), config);
    if (outcome === "rejects") await expect(read).rejects.toBe(error);
    else await expect(read).resolves.toMatchObject({ payPriceUsd: null, solPriceUsd: null });
  });
});

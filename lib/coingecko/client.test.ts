import { afterEach, describe, expect, it, vi } from "vitest";
import { type AppConfig, parseConfig } from "@/lib/config";
import { coingeckoGet, fetchPublic } from "./client";
import { CoingeckoError } from "./errors";
import { z } from "zod";
import { gaugeEnv } from "@/lib/test/gauge-env";
import { swapEnv } from "@/lib/test/swap-env";
import { rateLimitEnv } from "@/lib/test/rate-limit-env";

const KEY = "fakefakefakefakefake";
const env = {
  COINGECKO_API_KEY: KEY,
  COINGECKO_PRO_BASE_URL: "https://pro.example.test/api/v3",
  COINGECKO_PUBLIC_BASE_URL: "https://public.example.test/api/v2",
  COINGECKO_PUBLIC_API_BASE_URL: "https://public-api.example.test/api/v3",
  COINGECKO_NETWORK: "solana",
  COINGECKO_CACHE_SECONDS: "60",
  COINGECKO_TIMEOUT_MS: "2500",
  SOL_MINT: "So11111111111111111111111111111111111111112",
  SOLANA_RPC_URL: "https://rpc.example.test",
  JUPITER_API_BASE_URL: "https://jup.example.test/swap/v1",
  ANGLER_API_BASE_URL: "https://angler.example.test",
  DEFAULT_TOKEN_MINT: "DemoToken1111111111111111111111111111111111",
  SWAP_QUOTE_MAX_AGE_SECONDS: "30",
  UPSTREAM_TIMEOUT_MS: "10000",
  NETWORK_FEE_ESTIMATE_LAMPORTS: "5000",
  THIN_LIQUIDITY_TRADE_SHARE: "0.01",
  MARKET_PRICE_MAX_GAP_MINUTES: "15",
  QUOTE_ASSET_ADDRESSES: "So11111111111111111111111111111111111111112",
  REPORT_MAX_TRADES: "200",
  REPORT_CONCURRENCY: "5",
  REPORT_CACHE_MAX_WALLETS: "50",
  SOL_FEE_POOL_FALLBACKS: "2",
  HEADLINE_CANDLE_PAGES: "3",
  HEADLINE_DEFAULT_MIN_IMPORTANCE: "70",
  HEADLINE_DEFAULT_SIZE_USD: "1000",
  HEADLINE_DEFAULT_HOLDING_MINUTES: "60",
  HEADLINE_DEFAULT_MAX_COST_BPS: "50",
  HEADLINE_POLL_SECONDS: "30",
  HEADLINE_POLL_LOOKBACK_MINUTES: "30",
  HEADLINE_CACHE_MAX_TOKENS: "200",
  LATENCY_MAX_LOOKBACK_HOURS: "24",
  ...gaugeEnv,
  ...swapEnv,
  ...rateLimitEnv,
};
const config: AppConfig = parseConfig(env);
const POOL = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const request = { path: `/onchain/networks/solana/pools/${POOL}`, query: { include: "dex" } };
const schema = z.object({ ok: z.boolean() });

function respond(status: number, body: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body, { status })),
  );
}

async function failure(run: () => Promise<unknown>): Promise<CoingeckoError> {
  try {
    await run();
  } catch (error) {
    if (error instanceof CoingeckoError) return error;
    throw error;
  }
  throw new Error("expected the call to fail");
}

afterEach(() => vi.unstubAllGlobals());

describe("coingeckoGet", () => {
  it("sends the key in the header, not in the url, with the configured cache time", async () => {
    respond(200, JSON.stringify({ ok: true }));
    await expect(coingeckoGet(request, schema, config)).resolves.toEqual({ ok: true });
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(String(url)).toBe(`https://pro.example.test/api/v3/onchain/networks/solana/pools/${POOL}?include=dex`);
    expect(String(url)).not.toContain(KEY);
    expect(init).toMatchObject({ headers: { "x-cg-pro-api-key": KEY }, next: { revalidate: 60 } });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("fails with a timeout error when Coingecko does not answer in time", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new DOMException("The operation timed out.", "TimeoutError"))),
    );
    const error = await failure(() => coingeckoGet(request, schema, config));
    expect(error).toMatchObject({ kind: "timeout", endpoint: request.path });
    expect(error.message).toContain("2500 ms");
  });

  it("gives a 429 its own error kind", async () => {
    respond(429, JSON.stringify({ status: { error_message: "Too many requests" } }));
    expect(await failure(() => coingeckoGet(request, schema, config))).toMatchObject({
      kind: "rate_limit",
      status: 429,
    });
  });

  it("names status and endpoint in the error, and drops a key the server echoes back", async () => {
    respond(401, JSON.stringify({ status: { error_message: `Invalid key ${KEY}` } }));
    const error = await failure(() => coingeckoGet(request, schema, config));
    expect(error).toMatchObject({ kind: "http", status: 401, endpoint: request.path });
    expect(error.message).toContain("401");
    expect(error.message).not.toContain(KEY);
  });

  it("does not return a 200 body that contains the key", async () => {
    respond(200, JSON.stringify({ ok: true, echo: KEY }));
    const error = await failure(() => coingeckoGet(request, schema, config));
    expect(error.message).not.toContain(KEY);
  });

  it("keeps the key out of network and schema errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError(`fetch failed for ${KEY}`))),
    );
    const network = await failure(() => coingeckoGet(request, schema, config));
    expect(network.kind).toBe("network");
    expect(network.message).not.toContain(KEY);

    respond(200, JSON.stringify({ ok: "yes" }));
    const shape = await failure(() => coingeckoGet(request, schema, config));
    expect(shape.kind).toBe("schema");
    expect(shape.message).not.toContain(KEY);
  });
});

describe("fetchPublic", () => {
  it("calls the public base url without the onchain prefix and sends no key", async () => {
    respond(200, JSON.stringify({ ok: true }));
    await expect(fetchPublic(request, config)).resolves.toEqual({ ok: true });
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(String(url)).toBe(`https://public.example.test/api/v2/networks/solana/pools/${POOL}?include=dex`);
    expect(init?.headers).toEqual({ accept: "application/json" });
  });

  it("gives a 429 its own error kind", async () => {
    respond(429, "{}");
    expect(await failure(() => fetchPublic(request, config))).toMatchObject({ kind: "rate_limit", status: 429 });
  });
});

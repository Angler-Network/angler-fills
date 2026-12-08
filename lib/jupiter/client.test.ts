import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/swap/quote/route";
import { POST } from "@/app/api/swap/transaction/route";
import { NextRequest } from "next/server";
import { buildQuoteUrl, buildSwapBody } from "./client";
import example from "./quote.example.json";
import { quoteSchema } from "./schema";
import { gaugeEnv } from "@/lib/test/gauge-env";
import { rateLimitEnv } from "@/lib/test/rate-limit-env";

const SOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const WALLET = "11111111111111111111111111111112";
const FEE_PARAMS = ["platformFeeBps", "feeBps", "feeAccount", "referralAccount", "referralFee"];

const env = {
  COINGECKO_PRO_BASE_URL: "https://pro.example.test/api/v3",
  COINGECKO_PUBLIC_BASE_URL: "https://public.example.test/api/v2",
  COINGECKO_PUBLIC_API_BASE_URL: "https://public-api.example.test/api/v3",
  COINGECKO_NETWORK: "solana",
  COINGECKO_CACHE_SECONDS: "60",
  COINGECKO_TIMEOUT_MS: "10000",
  DEMO_WALLET_ADDRESS: "DemoWa11et1111111111111111111111111111111111",
  SOLANA_RPC_URL: "https://rpc.example.test",
  SOL_MINT: SOL,
  JUPITER_API_BASE_URL: "https://jup.example.test/swap/v1",
  ANGLER_API_BASE_URL: "https://angler.example.test",
  JUPITER_API_KEY: "fake-key",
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
  ...rateLimitEnv,
};

function stubJupiter(body: unknown) {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  const fetchMock = vi.fn(async () => Response.json(body));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("quote request", () => {
  it("sends only the route parameters and Auto slippage leaves slippageBps out", () => {
    const url = buildQuoteUrl(env.JUPITER_API_BASE_URL, { inputMint: SOL, outputMint: USDC, amount: "1000" });
    expect([...url.searchParams.keys()].sort()).toEqual(["amount", "inputMint", "outputMint"]);
    expect(url.pathname).toBe("/swap/v1/quote");
  });

  it("sends a fixed slippage when the user set one", () => {
    const url = buildQuoteUrl(env.JUPITER_API_BASE_URL, {
      inputMint: SOL,
      outputMint: USDC,
      amount: "1000",
      slippageBps: 100,
    });
    expect(url.searchParams.get("slippageBps")).toBe("100");
  });
});

describe("GET /api/swap/quote", () => {
  it("never sends a fee or referral parameter to Jupiter", async () => {
    const fetchMock = stubJupiter(example);
    const request = new NextRequest(
      `http://localhost/api/swap/quote?inputMint=${SOL}&outputMint=${USDC}&amount=1000&slippageBps=100`,
    );
    const response = await GET(request);
    expect(response.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    for (const name of FEE_PARAMS) expect(url.searchParams.has(name)).toBe(false);
    expect(new Headers(init.headers).get("x-api-key")).toBe("fake-key");
  });

  it("rejects a request for the same token on both sides", async () => {
    const fetchMock = stubJupiter(example);
    const response = await GET(
      new NextRequest(`http://localhost/api/swap/quote?inputMint=${SOL}&outputMint=${SOL}&amount=1000`),
    );
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/swap/transaction", () => {
  const post = (body: unknown) =>
    POST(new NextRequest("http://localhost/api/swap/transaction", { method: "POST", body: JSON.stringify(body) }));

  it("sends the quote unchanged and no fee account", async () => {
    const fetchMock = stubJupiter({ swapTransaction: "AQAB", lastValidBlockHeight: 10 });
    const response = await post({ quote: example, userPublicKey: WALLET });
    expect(await response.json()).toEqual({ transaction: "AQAB", lastValidBlockHeight: 10 });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const sent = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(sent.quoteResponse).toEqual(example);
    for (const name of FEE_PARAMS) expect(sent).not.toHaveProperty(name);
  });

  it("refuses a quote that carries a platform fee", async () => {
    const fetchMock = stubJupiter({ swapTransaction: "AQAB", lastValidBlockHeight: 10 });
    const response = await post({
      quote: { ...example, platformFee: { amount: "1", feeBps: 10 } },
      userPublicKey: WALLET,
    });
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/swap/transaction with a tampered quote", () => {
  const post = (quote: unknown) =>
    POST(
      new NextRequest("http://localhost/api/swap/transaction", {
        method: "POST",
        body: JSON.stringify({ quote, userPublicKey: WALLET }),
      }),
    );

  it.each([
    ["a zero minimum received", { otherAmountThreshold: "0" }],
    ["a minimum received below what the slippage allows", { otherAmountThreshold: "1000" }],
    ["a minimum received above the output", { otherAmountThreshold: "597241" }],
    ["an exact-out quote", { swapMode: "ExactOut" }],
    ["slippage above the maximum", { slippageBps: 9000, otherAmountThreshold: "59724" }],
    ["slippage of zero", { slippageBps: 0 }],
    ["an amount past u64", { inAmount: "18446744073709551616" }],
  ])("never reaches Jupiter with %s", async (_name, change) => {
    const fetchMock = stubJupiter({ swapTransaction: "AQAB", lastValidBlockHeight: 10 });
    expect((await post({ ...example, ...change })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("quote request amount", () => {
  it("rejects an amount past u64 and accepts the maximum", async () => {
    const fetchMock = stubJupiter(example);
    const get = (amount: string) =>
      GET(new NextRequest(`http://localhost/api/swap/quote?inputMint=${SOL}&outputMint=${USDC}&amount=${amount}`));
    expect((await get("18446744073709551616")).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await get("18446744073709551615")).status).toBe(200);
  });
});

describe("Jupiter failures", () => {
  const quoteRequest = () =>
    new NextRequest(`http://localhost/api/swap/quote?inputMint=${SOL}&outputMint=${USDC}&amount=1000`);

  function stubStatus(status: number, error: string) {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error }, { status })),
    );
  }

  it("answers a Jupiter rate limit with 429 and a fixed text", async () => {
    stubStatus(429, "Rate limit exceeded for key abc");
    const response = await GET(quoteRequest());
    expect(response.status).toBe(429);
    expect(JSON.stringify(await response.json())).not.toContain("abc");
  });

  it.each([401, 403, 500])("answers a Jupiter %i with 502 and a fixed text", async (status) => {
    stubStatus(status, "key abc is not allowed");
    const response = await GET(quoteRequest());
    expect(response.status).toBe(502);
    expect(JSON.stringify(await response.json())).not.toContain("abc");
  });

  it("passes Jupiter's reason for a rejected quote request", async () => {
    stubStatus(400, "Could not find any route");
    const response = await GET(quoteRequest());
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Could not find any route" });
  });

  it("gives every Jupiter call a timeout from the config", async () => {
    const fetchMock = stubJupiter(example);
    await GET(quoteRequest());
    const [, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("answers a timeout with 504", async () => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("timed out", "TimeoutError");
      }),
    );
    expect((await GET(quoteRequest())).status).toBe(504);
  });
});

describe("swap body", () => {
  it("has exactly the quote, the wallet and the compute limit option", () => {
    const body = buildSwapBody(quoteSchema.parse(example), WALLET);
    expect(Object.keys(body).sort()).toEqual(["dynamicComputeUnitLimit", "quoteResponse", "userPublicKey"]);
  });
});

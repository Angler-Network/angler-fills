import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/swap/quote/route";
import { POST } from "@/app/api/swap/transaction/route";
import { NextRequest } from "next/server";
import { buildQuoteUrl, buildSwapBody } from "./client";
import example from "./quote.example.json";
import { quoteSchema } from "./schema";

const SOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const WALLET = "11111111111111111111111111111112";
const FEE_PARAMS = ["platformFeeBps", "feeBps", "feeAccount", "referralAccount", "referralFee"];

const env = {
  COINGECKO_PRO_BASE_URL: "https://pro.example.test/api/v3",
  COINGECKO_NETWORK: "solana",
  COINGECKO_CACHE_SECONDS: "60",
  DEMO_WALLET_ADDRESS: "DemoWa11et1111111111111111111111111111111111",
  SOLANA_RPC_URL: "https://rpc.example.test",
  SOL_MINT: SOL,
  JUPITER_API_BASE_URL: "https://jup.example.test/swap/v1",
  JUPITER_API_KEY: "fake-key",
  DEFAULT_TOKEN_MINT: "DemoToken1111111111111111111111111111111111",
  THIN_LIQUIDITY_TRADE_SHARE: "0.01",
  MARKET_PRICE_MAX_GAP_MINUTES: "15",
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

describe("swap body", () => {
  it("has exactly the quote, the wallet and the compute limit option", () => {
    const body = buildSwapBody(quoteSchema.parse(example), WALLET);
    expect(Object.keys(body).sort()).toEqual(["dynamicComputeUnitLimit", "quoteResponse", "userPublicKey"]);
  });
});

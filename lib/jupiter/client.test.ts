import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/swap/quote/route";
import { POST } from "@/app/api/swap/transaction/route";
import { NextRequest } from "next/server";
import { buildQuoteUrl } from "./client";
import example from "@/tests/support/jupiter-quote.example.json";
import { reportEnv } from "@/tests/support/report-env";

const SOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const WALLET = "11111111111111111111111111111112";

const env = { ...reportEnv, JUPITER_API_KEY: "fake-key" };

// Route-level failure texts, the key and the fee parameters are asserted in tests/integration/swap.integration.test.ts.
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
  it("sends only the route parameters, and Auto slippage leaves slippageBps out", () => {
    const url = buildQuoteUrl(env.JUPITER_API_BASE_URL, { inputMint: SOL, outputMint: USDC, amount: "1000" });
    expect([...url.searchParams.keys()].sort()).toEqual(["amount", "inputMint", "outputMint"]);
    expect(url.pathname).toBe("/swap/v1/quote");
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
    ["a platform fee", { platformFee: { amount: "1", feeBps: 10 } }],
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

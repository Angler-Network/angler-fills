import { beforeEach, describe, expect, it, vi } from "vitest";
import quoteExample from "@/lib/jupiter/quote.example.json";
import { sampleAddress } from "@/lib/test/solana-samples";
import { SOL, USDC } from "./support/addresses";
import { FAKE_JUPITER_KEY, HOSTS, useLiveEnv } from "./support/env";
import { fakeRpc, simulation } from "./support/fake-rpc";
import { type UpstreamHandler, installUpstreams, jsonResponse, timeout } from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute, postRequest } from "./support/routes";

const WALLET = sampleAddress(1);
const QUOTE_PATH = "/api/swap/quote";
const TRANSACTION_PATH = "/api/swap/transaction";
const SWAP_TRANSACTION = { swapTransaction: "AQABAgMEBQYH", lastValidBlockHeight: 412_345_678 };
const QUOTE_QUERY = { inputMint: SOL, outputMint: USDC, amount: "10000000", slippageBps: "50" };

/** What the browser gets when Jupiter fails: its own text passes only for a rejected request. */
const JUPITER_FAILURES: { name: string; handler: UpstreamHandler; status: number; error: string }[] = [
  {
    name: "rate limits",
    handler: () => jsonResponse({ error: "Rate limit exceeded" }, 429),
    status: 429,
    error: "The swap service is busy. Try again in a moment.",
  },
  {
    name: "answers 500 with an internal message",
    handler: () => jsonResponse({ error: "upstream db at 10.0.0.7 is down" }, 500),
    status: 502,
    error: "The swap service is unavailable.",
  },
  {
    name: "refuses the key",
    handler: () => jsonResponse({ error: "Unauthorized" }, 401),
    status: 502,
    error: "The swap service is unavailable.",
  },
  { name: "times out", handler: timeout, status: 504, error: "The swap service took too long to answer." },
  {
    name: "sends a body that is not a quote",
    handler: () => jsonResponse({ unexpected: true }),
    status: 502,
    error: "Jupiter returned a response this app does not understand.",
  },
  {
    name: "finds no route",
    handler: () => jsonResponse({ error: "Could not find any route", errorCode: "COULD_NOT_FIND_ANY_ROUTE" }, 400),
    status: 400,
    error: "Could not find any route",
  },
];

const RUNS = fakeRpc({ simulateTransaction: () => simulation(null) });

function jupiter(quote: unknown = quoteExample): UpstreamHandler {
  return ({ url }) => (url.pathname.endsWith("/quote") ? jsonResponse(quote) : jsonResponse(SWAP_TRANSACTION));
}

beforeEach(() => {
  useLiveEnv();
});

describe("GET /api/swap/quote", () => {
  it("passes Jupiter's quote on unchanged and asks for the route alone, with no fee", async () => {
    const { calls } = installUpstreams({ [HOSTS.jupiter]: jupiter() });
    const answer = await answerOf(await (await loadRoute("swap/quote")).GET(getRequest(QUOTE_PATH, QUOTE_QUERY)));

    expect(answer.status).toBe(200);
    expect(answer.body).toEqual(quoteExample);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.headers.get("x-api-key")).toBe(FAKE_JUPITER_KEY);
    expect([...(calls[0]?.url.searchParams.keys() ?? [])].sort()).toEqual([
      "amount",
      "inputMint",
      "outputMint",
      "slippageBps",
    ]);
    expect(calls[0]?.url.searchParams.get("slippageBps")).toBe(QUOTE_QUERY.slippageBps);
    expect(calls[0]?.url.searchParams.get("amount")).toBe(QUOTE_QUERY.amount);
  });

  it.each([
    ["no amount", { inputMint: SOL, outputMint: USDC }],
    ["a zero amount", { ...QUOTE_QUERY, amount: "0" }],
    ["a fractional amount", { ...QUOTE_QUERY, amount: "1.5" }],
    ["an amount above a u64", { ...QUOTE_QUERY, amount: "18446744073709551616" }],
    ["the same mint on both sides", { ...QUOTE_QUERY, outputMint: SOL }],
    ["a slippage far above the limit", { ...QUOTE_QUERY, slippageBps: "99999" }],
    ["an output that is not an address", { ...QUOTE_QUERY, outputMint: "nope" }],
  ])("refuses %s before it calls Jupiter", async (_name, query) => {
    const { calls } = installUpstreams({ [HOSTS.jupiter]: jupiter() });
    const answer = await answerOf(await (await loadRoute("swap/quote")).GET(getRequest(QUOTE_PATH, query)));
    expect(answer).toMatchObject({ status: 400, body: { error: "Invalid quote request." } });
    expect(calls).toEqual([]);
  });

  it.each(JUPITER_FAILURES)("answers a fixed text when Jupiter $name", async ({ handler, status, error }) => {
    installUpstreams({ [HOSTS.jupiter]: handler });
    const answer = await answerOf(await (await loadRoute("swap/quote")).GET(getRequest(QUOTE_PATH, QUOTE_QUERY)));
    expect({ status: answer.status, body: answer.body }).toEqual({ status, body: { error } });
  });
});

describe("POST /api/swap/transaction", () => {
  const body = { quote: quoteExample, userPublicKey: WALLET };

  it("sends the quote the user saw back to Jupiter with no fee account", async () => {
    const { calls } = installUpstreams({ [HOSTS.jupiter]: jupiter(), [HOSTS.solanaRpc]: RUNS });
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
    );

    expect(answer).toMatchObject({
      status: 200,
      body: {
        transaction: SWAP_TRANSACTION.swapTransaction,
        lastValidBlockHeight: SWAP_TRANSACTION.lastValidBlockHeight,
        sendTimeoutSeconds: 65,
      },
    });
    const sent: Record<string, unknown> = JSON.parse(calls[0]?.body ?? "{}");
    expect(sent["quoteResponse"]).toEqual(quoteExample);
    expect(sent["userPublicKey"]).toBe(WALLET);
    expect(Object.keys(sent).sort()).toEqual([
      "dynamicComputeUnitLimit",
      "prioritizationFeeLamports",
      "quoteResponse",
      "userPublicKey",
    ]);
    expect(sent["prioritizationFeeLamports"]).toEqual({
      priorityLevelWithMaxLamports: { priorityLevel: "high", maxLamports: 100000 },
    });
  });

  it.each([
    ["a body that is not JSON", "{ not json"],
    ["no wallet", { quote: quoteExample }],
    ["a wallet that is not an address", { ...body, userPublicKey: "nope" }],
    [
      "a minimum received of zero, which signs the output away",
      { ...body, quote: { ...quoteExample, otherAmountThreshold: "0" } },
    ],
    ["an ExactOut quote", { ...body, quote: { ...quoteExample, swapMode: "ExactOut" } }],
    ["a slippage outside the limit", { ...body, quote: { ...quoteExample, slippageBps: 9999 } }],
  ])("refuses %s before it calls Jupiter", async (_name, payload) => {
    const { calls } = installUpstreams({ [HOSTS.jupiter]: jupiter() });
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, payload)),
    );
    expect(answer).toMatchObject({ status: 400, body: { error: "Invalid swap request." } });
    expect(calls).toEqual([]);
  });

  it("simulates the exact bytes it hands back, at confirmed whatever level a sent swap must reach, without checking a signature nobody gave yet", async () => {
    vi.stubEnv("SOLANA_COMMITMENT", "finalized");
    const { calls } = installUpstreams({ [HOSTS.jupiter]: jupiter(), [HOSTS.solanaRpc]: RUNS });
    await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body));

    const rpcCall = calls.find((call) => call.url.hostname === HOSTS.solanaRpc);
    expect(JSON.parse(rpcCall?.body ?? "{}")).toMatchObject({
      method: "simulateTransaction",
      params: [
        SWAP_TRANSACTION.swapTransaction,
        { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" },
      ],
    });
  });

  it("refuses to hand over a swap that would fail, and says why in plain words", async () => {
    installUpstreams({
      [HOSTS.jupiter]: jupiter(),
      [HOSTS.solanaRpc]: fakeRpc({
        simulateTransaction: () =>
          simulation({ InstructionError: [3, { Custom: 1 }] }, ["Program log: Error: insufficient funds"]),
      }),
    });
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
    );
    expect(answer).toMatchObject({
      status: 422,
      body: { error: "Your wallet does not hold enough of the token you are selling. Nothing was signed." },
    });
    expect(answer.text).not.toContain(SWAP_TRANSACTION.swapTransaction);
  });

  it.each([
    [
      "answers HTTP 500",
      () => jsonResponse({ error: "node is behind" }, 500),
      502,
      "The Solana network service is unavailable. Nothing was signed or sent.",
    ],
    ["times out", timeout, 504, "The swap service took too long to answer."],
    [
      "sends an answer this app does not understand",
      () => jsonResponse({ jsonrpc: "2.0", id: 1, result: { unexpected: true } }),
      502,
      "The Solana network service is unavailable. Nothing was signed or sent.",
    ],
  ])("refuses to hand over a swap it could not check when the RPC %s", async (_name, rpc, status, error) => {
    installUpstreams({ [HOSTS.jupiter]: jupiter(), [HOSTS.solanaRpc]: rpc });
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
    );
    expect({ status: answer.status, body: answer.body }).toEqual({ status, body: { error } });
  });

  it("refuses a quote that carries a platform fee", async () => {
    const { calls } = installUpstreams({ [HOSTS.jupiter]: jupiter() });
    const feeQuote = { ...quoteExample, platformFee: { amount: "1000", feeBps: 10 } };
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, { ...body, quote: feeQuote })),
    );
    expect(answer).toMatchObject({ status: 400, body: { error: "A quote with a platform fee is not accepted." } });
    expect(calls).toEqual([]);
  });

  it.each(JUPITER_FAILURES.filter((failure) => failure.name !== "sends a body that is not a quote"))(
    "answers a fixed text when Jupiter $name",
    async ({ handler, status, error }) => {
      installUpstreams({ [HOSTS.jupiter]: handler });
      const answer = await answerOf(
        await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
      );
      expect({ status: answer.status, body: answer.body }).toEqual({ status, body: { error } });
    },
  );

  it("answers a fixed text when Jupiter sends a swap with no transaction", async () => {
    installUpstreams({ [HOSTS.jupiter]: () => jsonResponse({ lastValidBlockHeight: 1 }) });
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
    );
    expect(answer).toMatchObject({
      status: 502,
      body: { error: "Jupiter returned a response this app does not understand." },
    });
  });
});

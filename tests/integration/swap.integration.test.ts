import { beforeEach, describe, expect, it } from "vitest";
import quoteExample from "@/tests/support/jupiter-quote.example.json";
import { SOL, USDC } from "./support/addresses";
import { FAKE_JUPITER_KEY, HOSTS, useLiveEnv } from "./support/env";
import { installUpstreams } from "./support/fake-upstream";
import { fakeRpc } from "./support/fake-rpc";
import { answerOf, getRequest, loadRoute } from "./support/routes";
import { JUPITER_FAILURES, jupiter } from "./support/swap";

const QUOTE_PATH = "/api/swap/quote";
const QUOTE_QUERY = { inputMint: SOL, outputMint: USDC, amount: "10000000", slippageBps: "50" };

beforeEach(() => {
  useLiveEnv();
});

describe("GET /api/swap/quote", () => {
  it("passes Jupiter's quote on unchanged, asks for the route alone, and adds the fee its swap will pay", async () => {
    const feeAccounts: unknown[] = [];
    const { calls } = installUpstreams({
      [HOSTS.jupiter]: jupiter(),
      [HOSTS.solanaRpc]: fakeRpc({
        getRecentPrioritizationFees: (params) => {
          feeAccounts.push(params[0]);
          // Paid fees per unit 50,000, 84,542 and 100,000 micro-lamports: the 75th percentile is 100,000.
          return { result: [0, 50000, 84542, 100000].map((prioritizationFee) => ({ slot: 1, prioritizationFee })) };
        },
      }),
    });
    const answer = await answerOf(await (await loadRoute("swap/quote")).GET(getRequest(QUOTE_PATH, QUOTE_QUERY)));

    expect(answer.status).toBe(200);
    // The quote itself is untouched (it goes back to Jupiter as received); the read time, the source and the fee sit
    // beside it. The priority fee is the swap build's: 100,000 micro-lamports at the 200,000-unit floor, 20,000 lamports.
    expect(answer.body).toEqual({
      quote: quoteExample,
      provenance: {
        source: "swap API /quote",
        endpoint: "/swap/v1/quote",
        readAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
        mode: "live",
        cacheSeconds: null,
      },
      networkFee: {
        baseLamports: 5000,
        priorityLamports: 20000,
        lamports: 25000,
        units: 200000,
        microLamports: 100000,
      },
    });
    // The fees are read on the route's pool accounts.
    expect(feeAccounts).toEqual([quoteExample.routePlan.map((leg) => leg.swapInfo.ammKey)]);
    const jupiterCalls = calls.filter((call) => call.url.hostname === HOSTS.jupiter);
    expect(jupiterCalls).toHaveLength(1);
    expect(jupiterCalls[0]?.headers.get("x-api-key")).toBe(FAKE_JUPITER_KEY);
    expect([...(jupiterCalls[0]?.url.searchParams.keys() ?? [])].sort()).toEqual([
      "amount",
      "inputMint",
      "outputMint",
      "slippageBps",
    ]);
    expect(jupiterCalls[0]?.url.searchParams.get("slippageBps")).toBe(QUOTE_QUERY.slippageBps);
    expect(jupiterCalls[0]?.url.searchParams.get("amount")).toBe(QUOTE_QUERY.amount);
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
    expect(answer).toMatchObject({ status: 400, body: { error: "invalid_query", fields: expect.any(Object) } });
    expect(calls).toEqual([]);
  });

  it.each(JUPITER_FAILURES)("answers a fixed text when Jupiter $name", async ({ handler, status, code, message }) => {
    installUpstreams({ [HOSTS.jupiter]: handler });
    const answer = await answerOf(await (await loadRoute("swap/quote")).GET(getRequest(QUOTE_PATH, QUOTE_QUERY)));
    expect({ status: answer.status, body: answer.body }).toEqual({ status, body: { error: code, message } });
  });
});

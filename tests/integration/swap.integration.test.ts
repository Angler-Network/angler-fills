import { beforeEach, describe, expect, it } from "vitest";
import quoteExample from "@/lib/jupiter/quote.example.json";
import { SOL, USDC } from "./support/addresses";
import { FAKE_JUPITER_KEY, HOSTS, useLiveEnv } from "./support/env";
import { installUpstreams } from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";
import { JUPITER_FAILURES, jupiter } from "./support/swap";

const QUOTE_PATH = "/api/swap/quote";
const QUOTE_QUERY = { inputMint: SOL, outputMint: USDC, amount: "10000000", slippageBps: "50" };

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

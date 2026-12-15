import { beforeEach, describe, expect, it, vi } from "vitest";
import quoteExample from "@/tests/support/jupiter-quote.example.json";
import { sampleAddress } from "@/tests/support/solana-samples";
import { jupiterTransaction, readBack } from "@/tests/support/swap-transaction";
import { HOSTS, useLiveEnv } from "./support/env";
import { simulation } from "./support/fake-rpc";
import { installUpstreams, jsonResponse, timeout } from "./support/fake-upstream";
import { answerOf, loadRoute, postRequest } from "./support/routes";
import {
  JUPITER_FAILURES,
  JUPITER_TRANSACTION,
  RUNS,
  SWAP_TRANSACTION,
  WALLET,
  jupiter,
  simulationsOf,
  swapRpc,
} from "./support/swap";

const TRANSACTION_PATH = "/api/swap/transaction";
const MIB = 1024 * 1024;

beforeEach(() => {
  useLiveEnv();
});

describe("POST /api/swap/transaction", () => {
  const body = { quote: quoteExample, userPublicKey: WALLET };

  it("sends the quote the user saw back to Jupiter with no fee account and no compute budget of Jupiter's", async () => {
    const { calls } = installUpstreams({ [HOSTS.jupiter]: jupiter(), [HOSTS.solanaRpc]: RUNS });
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
    );

    expect(answer).toMatchObject({
      status: 200,
      body: { lastValidBlockHeight: SWAP_TRANSACTION.lastValidBlockHeight, sendTimeoutSeconds: 65 },
    });
    const sent: Record<string, unknown> = JSON.parse(calls[0]?.body ?? "{}");
    expect(sent["quoteResponse"]).toEqual(quoteExample);
    expect(sent["userPublicKey"]).toBe(WALLET);
    expect(Object.keys(sent).sort()).toEqual(["quoteResponse", "userPublicKey"]);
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
    expect(answer).toMatchObject({ status: 400, body: { error: "invalid_body" } });
    expect(calls).toEqual([]);
  });

  it.each([
    ["a small swap: the floors hold", { unitsConsumed: 120_000, loadedAccountsDataSize: 500_000 }, 200_000, MIB],
    [
      "a large one: used + 15% + 20,000 units and loaded + 25% + 16 KB",
      { unitsConsumed: 400_000, loadedAccountsDataSize: 3_000_000 },
      480_000,
      3_766_384,
    ],
    ["a simulation that did not report the account data: the ceiling", { unitsConsumed: 120_000 }, 200_000, 64 * MIB],
    ["a simulation that reported nothing: the minimum limit, and the ceiling for the data", {}, 200_000, 64 * MIB],
  ])(
    "hands back the swap rebuilt with limits and a price from its simulation, and simulates those exact bytes, for %s",
    async (_name, measured, computeUnits, loadedBytes) => {
      vi.stubEnv("SOLANA_COMMITMENT", "finalized");
      const { calls } = installUpstreams({
        [HOSTS.jupiter]: jupiter(),
        [HOSTS.solanaRpc]: swapRpc(() => simulation(null, null, measured)),
      });
      const answer = await answerOf(
        await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
      );

      const transaction = (answer.body as { transaction: string }).transaction;
      expect(answer.status).toBe(200);
      expect(readBack(transaction)).toMatchObject({
        version: 0,
        computeUnits,
        loadedBytes,
        microLamports: 100_000n,
      });
      expect(readBack(transaction).order).toEqual(["budget:2", "budget:4", "budget:3", "swap"]);
      expect(readBack(transaction).swaps).toEqual(readBack(JUPITER_TRANSACTION).swaps);

      const runs = simulationsOf(calls);
      expect(runs).toHaveLength(2);
      const config = { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" };
      expect(runs[0]?.params?.[1]).toEqual(config);
      expect(runs[1]?.params).toEqual([transaction, config]);
      expect(readBack(String(runs[0]?.params?.[0]))).toMatchObject({ computeUnits: 1_400_000 });
    },
  );

  it("refuses a route that leaves the wallet no room for its own instructions, before any simulation", async () => {
    vi.stubEnv("SWAP_TRANSACTION_SIZE_MARGIN_BYTES", "1200");
    const { calls } = installUpstreams({ [HOSTS.jupiter]: jupiter(), [HOSTS.solanaRpc]: RUNS });
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
    );
    expect(answer).toMatchObject({
      status: 422,
      body: {
        error: "swap_refused",
        message: "This route is too large for the wallet; try a smaller amount or another pair. Nothing was signed.",
      },
    });
    expect(simulationsOf(calls)).toEqual([]);
  });

  it.each([
    ["the measuring run", () => 1],
    ["the run on the final bytes", () => 2],
  ])("refuses to hand over a swap that would fail in %s, and says why in plain words", async (_name, failsAt) => {
    installUpstreams({
      [HOSTS.jupiter]: jupiter(),
      [HOSTS.solanaRpc]: swapRpc((call) =>
        call === failsAt()
          ? simulation({ InstructionError: [3, { Custom: 1 }] }, ["Program log: Error: insufficient funds"])
          : simulation(null),
      ),
    });
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
    );
    expect(answer).toMatchObject({
      status: 422,
      body: {
        error: "swap_refused",
        message: "Your wallet does not hold enough of the token you are selling. Nothing was signed.",
      },
    });
    expect(answer.body).not.toHaveProperty("transaction");
  });

  it.each([
    ["a market maker pays its fee: a JupiterZ route", jupiterTransaction({ feePayer: sampleAddress(2) })],
    ["a second account has to sign it", jupiterTransaction({ feePayer: WALLET, coSigner: sampleAddress(2) })],
  ])("refuses a swap whose %s, before the RPC is asked anything", async (_name, swapTransaction) => {
    const { calls } = installUpstreams({
      [HOSTS.jupiter]: ({ url }) =>
        url.pathname.endsWith("/quote")
          ? jsonResponse(quoteExample)
          : jsonResponse({ ...SWAP_TRANSACTION, swapTransaction }),
      [HOSTS.solanaRpc]: RUNS,
    });
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
    );
    expect(answer).toMatchObject({
      status: 422,
      body: {
        error: "swap_refused",
        message: expect.stringContaining("only swaps what your wallet alone signs and pays"),
      },
    });
    expect(calls.filter((call) => call.url.hostname === HOSTS.solanaRpc)).toEqual([]);
  });

  it.each([
    [
      "answers HTTP 500",
      () => jsonResponse({ error: "node is behind" }, 500),
      503,
      "The Solana network service is unavailable. Nothing was signed or sent.",
    ],
    ["times out", timeout, 503, "The swap service took too long to answer."],
    [
      "sends an answer this app does not understand",
      () => jsonResponse({ jsonrpc: "2.0", id: 1, result: { unexpected: true } }),
      503,
      "The Solana network service is unavailable. Nothing was signed or sent.",
    ],
  ])("refuses to hand over a swap it could not check when the RPC %s", async (_name, rpc, status, message) => {
    installUpstreams({ [HOSTS.jupiter]: jupiter(), [HOSTS.solanaRpc]: rpc });
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
    );
    expect({ status: answer.status, body: answer.body }).toEqual({
      status,
      body: { error: "upstream_failed", message },
    });
  });

  it("refuses a quote that carries a platform fee", async () => {
    const { calls } = installUpstreams({ [HOSTS.jupiter]: jupiter() });
    const feeQuote = { ...quoteExample, platformFee: { amount: "1000", feeBps: 10 } };
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, { ...body, quote: feeQuote })),
    );
    expect(answer).toMatchObject({
      status: 400,
      body: { error: "swap_rejected", message: "A quote with a platform fee is not accepted." },
    });
    expect(calls).toEqual([]);
  });

  it.each(JUPITER_FAILURES.filter((failure) => failure.name !== "sends a body that is not a quote"))(
    "answers a fixed text when Jupiter $name",
    async ({ handler, status, code, message }) => {
      installUpstreams({ [HOSTS.jupiter]: handler });
      const answer = await answerOf(
        await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
      );
      expect({ status: answer.status, body: answer.body }).toEqual({ status, body: { error: code, message } });
    },
  );

  it("answers a fixed text when Jupiter sends a swap with no transaction", async () => {
    installUpstreams({ [HOSTS.jupiter]: () => jsonResponse({ lastValidBlockHeight: 1 }) });
    const answer = await answerOf(
      await (await loadRoute("swap/transaction")).POST(postRequest(TRANSACTION_PATH, body)),
    );
    expect(answer).toMatchObject({
      status: 503,
      body: { error: "upstream_failed", message: "Jupiter returned a response this app does not understand." },
    });
  });
});

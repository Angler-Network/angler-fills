import { beforeEach, describe, expect, it } from "vitest";
import { JUPITER_PROGRAM, signedTransaction, unsignedTransaction } from "@/tests/support/signed-transaction";
import { sampleAddress } from "@/tests/support/solana-samples";
import { HOSTS, useLiveEnv } from "./support/env";
import { fakeRpc, type RpcAnswer } from "./support/fake-rpc";
import { installUpstreams, jsonResponse, type UpstreamHandler } from "./support/fake-upstream";
import { answerOf, loadRoute, postRequest } from "./support/routes";

const SEND_PATH = "/api/swap/send";
const RPC_SECRET = "rpc-provider-key-123";
const LAST_VALID = 1000;

const CONFIRMED: RpcAnswer = { result: { value: [{ confirmationStatus: "confirmed", err: null }] } };
const NOT_SEEN: RpcAnswer = { result: { value: [null] } };
const BEFORE_EXPIRY: RpcAnswer = { result: LAST_VALID - 1 };
const AFTER_EXPIRY: RpcAnswer = { result: LAST_VALID + 1 };

const COMPUTE_BUDGET = "ComputeBudget111111111111111111111111111111";
const LIGHTHOUSE = "L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95";
const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

beforeEach(() => {
  useLiveEnv({
    SOLANA_RPC_URL: `https://${HOSTS.solanaRpc}/?api-key=${RPC_SECRET}`,
    SWAP_CONFIRM_POLL_MS: "10",
    SWAP_CONFIRM_TIMEOUT_SECONDS: "1",
  });
});

async function send(transaction: string) {
  return answerOf(
    await (
      await loadRoute("swap/send")
    ).POST(postRequest(SEND_PATH, { transaction, lastValidBlockHeight: LAST_VALID })),
  );
}

describe("POST /api/swap/send", () => {
  it("sends the bytes the wallet signed with the preflight on, waits for the commitment and answers the signature", async () => {
    const { base64, signature } = await signedTransaction();
    let polls = 0;
    const { calls } = installUpstreams({
      [HOSTS.solanaRpc]: fakeRpc({
        sendTransaction: () => ({ result: signature }),
        getSignatureStatuses: () => (++polls < 3 ? NOT_SEEN : CONFIRMED),
        getBlockHeight: () => BEFORE_EXPIRY,
      }),
    });

    const answer = await send(base64);

    expect(answer).toMatchObject({ status: 200, body: { signature } });
    const sent = JSON.parse(calls[0]?.body ?? "{}");
    expect(sent.method).toBe("sendTransaction");
    expect(sent.params).toEqual([
      base64,
      { encoding: "base64", skipPreflight: false, preflightCommitment: "confirmed" },
    ]);
  });

  it("runs the preflight at confirmed even when a swap must reach finalized to count", async () => {
    useLiveEnv({ SOLANA_COMMITMENT: "finalized", SWAP_CONFIRM_POLL_MS: "10", SWAP_CONFIRM_TIMEOUT_SECONDS: "1" });
    const { base64, signature } = await signedTransaction();
    const finalized: RpcAnswer = { result: { value: [{ confirmationStatus: "finalized", err: null }] } };
    const { calls } = installUpstreams({
      [HOSTS.solanaRpc]: fakeRpc({
        sendTransaction: () => ({ result: signature }),
        getSignatureStatuses: () => finalized,
      }),
    });

    expect((await send(base64)).status).toBe(200);
    expect(JSON.parse(calls[0]?.body ?? "{}").params[1]).toMatchObject({ preflightCommitment: "confirmed" });
  });

  it.each([
    [
      "the preflight finds the swap would fail",
      {
        sendTransaction: () => ({
          error: {
            code: -32002,
            message: "Transaction simulation failed: Error processing Instruction 3",
            data: {
              err: { InstructionError: [3, { Custom: 1 }] },
              logs: ["Program log: Error: insufficient funds"],
            },
          },
        }),
      },
      422,
      /does not hold enough of the token you are selling\. The transaction was not sent\./,
    ],
    [
      "the swap lands and fails on the network",
      {
        sendTransaction: () => ({ result: "sig" }),
        getSignatureStatuses: () => ({
          result: { value: [{ confirmationStatus: "confirmed", err: { InstructionError: [5, { Custom: 6001 }] } }] },
        }),
      },
      422,
      /failed on the network/,
    ],
    [
      "the swap is never seen before the wait ends",
      {
        sendTransaction: () => ({ result: "sig" }),
        getSignatureStatuses: () => NOT_SEEN,
        getBlockHeight: () => BEFORE_EXPIRY,
      },
      503,
      /not confirmed yet\. It may still land\. Check the signature/,
    ],
    [
      "the chain passes the last valid block height and the swap was never seen",
      {
        sendTransaction: () => ({ result: "sig" }),
        getSignatureStatuses: () => NOT_SEEN,
        getBlockHeight: () => AFTER_EXPIRY,
      },
      422,
      /expired before it landed\. It was not executed, so it is safe to try again/,
    ],
    [
      "the RPC refuses the call with an error code and its message carries the key",
      { sendTransaction: () => ({ error: { code: -32005, message: `bad key ${RPC_SECRET}` } }) },
      503,
      /may have been sent\. Check the signature before you try again/,
    ],
  ])("answers the signature to check when %s", async (_name, methods, status, message) => {
    const { base64, signature } = await signedTransaction();
    installUpstreams({ [HOSTS.solanaRpc]: fakeRpc(methods) });

    const answer = await send(base64);

    expect(answer.status).toBe(status);
    expect(answer.body).toMatchObject({ signature });
    expect((answer.body as { message: string }).message).toMatch(message);
    expect(answer.text).not.toContain(RPC_SECRET);
  });

  it("lands a swap that was in the last block the blockhash allowed", async () => {
    const { base64, signature } = await signedTransaction();
    let reads = 0;
    installUpstreams({
      [HOSTS.solanaRpc]: fakeRpc({
        sendTransaction: () => ({ result: signature }),
        getSignatureStatuses: () => (++reads < 2 ? NOT_SEEN : CONFIRMED),
        getBlockHeight: () => AFTER_EXPIRY,
      }),
    });
    expect(await send(base64)).toMatchObject({ status: 200, body: { signature } });
  });

  it.each<[string, UpstreamHandler]>([
    ["answers HTTP 429", () => jsonResponse({ error: "slow down" }, 429)],
    ["answers HTTP 502 with a page that is not JSON", () => new Response("<h1>Bad gateway</h1>", { status: 502 })],
    ["answers HTTP 504", () => new Response("", { status: 504 })],
    [
      "answers with a body that is not an answer",
      () => jsonResponse({ jsonrpc: "2.0", id: 1, result: { unexpected: true } }),
    ],
  ])("says the swap may have been sent, never that it was not, when the RPC %s on the send", async (_name, handler) => {
    const { base64, signature } = await signedTransaction();
    installUpstreams({ [HOSTS.solanaRpc]: handler });

    const answer = await send(base64);

    expect(answer.status).toBe(503);
    expect(answer.body).toMatchObject({ signature });
    expect((answer.body as { message: string }).message).toMatch(/may have been sent/);
    expect(answer.text).not.toMatch(/was not sent/);
  });

  it("stops waiting at the documented cap even when the poll interval is longer", async () => {
    useLiveEnv({ SWAP_CONFIRM_POLL_MS: "5000", SWAP_CONFIRM_TIMEOUT_SECONDS: "1" });
    const { base64, signature } = await signedTransaction();
    installUpstreams({
      [HOSTS.solanaRpc]: fakeRpc({
        sendTransaction: () => ({ result: signature }),
        getSignatureStatuses: () => NOT_SEEN,
        getBlockHeight: () => BEFORE_EXPIRY,
      }),
    });

    const started = Date.now();
    const answer = await send(base64);

    expect(answer.status).toBe(503);
    expect(Date.now() - started).toBeLessThan(2500);
  });

  describe("only a swap is sent", () => {
    it.each([
      ["a swap with its compute budget", [COMPUTE_BUDGET, TOKEN, JUPITER_PROGRAM]],
      ["a swap that Phantom added its Lighthouse assertion to", [COMPUTE_BUDGET, JUPITER_PROGRAM, LIGHTHOUSE]],
    ])("sends %s", async (_name, programs) => {
      const { base64, signature } = await signedTransaction(programs);
      installUpstreams({
        [HOSTS.solanaRpc]: fakeRpc({
          sendTransaction: () => ({ result: signature }),
          getSignatureStatuses: () => CONFIRMED,
        }),
      });
      expect(await send(base64)).toMatchObject({ status: 200, body: { signature } });
    });

    it.each([
      ["a program that is on no list", [JUPITER_PROGRAM, sampleAddress(9)]],
      ["an unlisted program among the listed ones", [COMPUTE_BUDGET, sampleAddress(9), TOKEN]],
      ["only an unlisted program", [sampleAddress(9)]],
    ])("refuses %s before it calls the RPC", async (_name, programs) => {
      const { base64 } = await signedTransaction(programs);
      const { calls } = installUpstreams({ [HOSTS.solanaRpc]: fakeRpc({}) });

      const answer = await send(base64);

      expect(answer.status).toBe(400);
      expect((answer.body as { message: string }).message).toMatch(/swaps only/);
      expect(calls).toEqual([]);
    });
  });

  it.each([
    ["a body with no transaction", { lastValidBlockHeight: LAST_VALID }],
    ["a body with no block height", { transaction: "AQID" }],
    ["text that is not base64", { transaction: "not base64 !!", lastValidBlockHeight: LAST_VALID }],
    ["a transaction above one packet", { transaction: "A".repeat(2000), lastValidBlockHeight: LAST_VALID }],
    ["bytes that are not a transaction", { transaction: "AQID", lastValidBlockHeight: LAST_VALID }],
  ])("refuses %s before it calls the RPC", async (_name, payload) => {
    const { calls } = installUpstreams({ [HOSTS.solanaRpc]: fakeRpc({}) });
    const answer = await answerOf(await (await loadRoute("swap/send")).POST(postRequest(SEND_PATH, payload)));
    expect(answer.status).toBe(400);
    expect(calls).toEqual([]);
  });

  it("refuses a transaction nobody signed before it calls the RPC", async () => {
    const { calls } = installUpstreams({ [HOSTS.solanaRpc]: fakeRpc({}) });
    const answer = await send(await unsignedTransaction());
    expect(answer.status).toBe(400);
    expect(calls).toEqual([]);
  });
});

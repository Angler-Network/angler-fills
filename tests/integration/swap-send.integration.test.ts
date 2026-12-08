import { beforeEach, describe, expect, it } from "vitest";
import { HOSTS, useLiveEnv } from "./support/env";
import { installUpstreams } from "./support/fake-upstream";
import { fakeRpc, type RpcAnswer } from "./support/fake-rpc";
import { answerOf, loadRoute, postRequest } from "./support/routes";
import { signedTransaction, unsignedTransaction } from "./support/signed-transaction";

const SEND_PATH = "/api/swap/send";
const RPC_SECRET = "rpc-provider-key-123";

const CONFIRMED: RpcAnswer = { result: { value: [{ confirmationStatus: "confirmed", err: null }] } };
const NOT_SEEN: RpcAnswer = { result: { value: [null] } };

beforeEach(() => {
  useLiveEnv({
    SOLANA_RPC_URL: `https://${HOSTS.solanaRpc}/?api-key=${RPC_SECRET}`,
    SWAP_CONFIRM_POLL_MS: "10",
    SWAP_CONFIRM_TIMEOUT_SECONDS: "1",
  });
});

async function send(transaction: string) {
  return answerOf(await (await loadRoute("swap/send")).POST(postRequest(SEND_PATH, { transaction })));
}

describe("POST /api/swap/send", () => {
  it("sends the bytes the wallet signed with the preflight on, waits for the commitment and answers the signature", async () => {
    const { base64, signature } = await signedTransaction();
    let polls = 0;
    const { calls } = installUpstreams({
      [HOSTS.solanaRpc]: fakeRpc({
        sendTransaction: () => ({ result: signature }),
        getSignatureStatuses: () => (++polls < 3 ? NOT_SEEN : CONFIRMED),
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
    expect(calls.filter((call) => JSON.parse(call.body ?? "{}").method === "getSignatureStatuses")).toHaveLength(3);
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
      { sendTransaction: () => ({ result: "sig" }), getSignatureStatuses: () => NOT_SEEN },
      504,
      /not confirmed yet\. It may still land\. Check the signature/,
    ],
    [
      "the RPC refuses the call and its message carries the key",
      { sendTransaction: () => ({ error: { code: -32005, message: `bad key ${RPC_SECRET}` } }) },
      502,
      /did not accept the transaction\. It was not sent\./,
    ],
  ])("answers the signature to check when %s", async (_name, methods, status, message) => {
    const { base64, signature } = await signedTransaction();
    installUpstreams({ [HOSTS.solanaRpc]: fakeRpc(methods) });

    const answer = await send(base64);

    expect(answer.status).toBe(status);
    expect(answer.body).toMatchObject({ signature });
    expect((answer.body as { error: string }).error).toMatch(message);
    expect(answer.text).not.toContain(RPC_SECRET);
  });

  it.each([
    ["a body with no transaction", {}],
    ["text that is not base64", { transaction: "not base64 !!" }],
    ["a transaction above one packet", { transaction: "A".repeat(2000) }],
    ["bytes that are not a transaction", { transaction: "AQID" }],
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

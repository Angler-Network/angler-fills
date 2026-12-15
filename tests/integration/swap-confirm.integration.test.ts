import { beforeEach, describe, expect, it } from "vitest";
import { sampleSignature } from "@/tests/support/solana-samples";
import { HOSTS, useLiveEnv } from "./support/env";
import { fakeRpc, type RpcAnswer } from "./support/fake-rpc";
import { installUpstreams } from "./support/fake-upstream";
import { answerOf, loadRoute, postRequest } from "./support/routes";

const LAST_VALID = 1000;
const CONFIRMED: RpcAnswer = { result: { value: [{ confirmationStatus: "confirmed", err: null }] } };
const NOT_SEEN: RpcAnswer = { result: { value: [null] } };
const BEFORE_EXPIRY: RpcAnswer = { result: LAST_VALID - 1 };
const AFTER_EXPIRY: RpcAnswer = { result: LAST_VALID + 1 };

beforeEach(() => {
  useLiveEnv({ SWAP_CONFIRM_POLL_MS: "10", SWAP_CONFIRM_TIMEOUT_SECONDS: "1" });
});

describe("POST /api/swap/confirm", () => {
  const SIGNATURE = sampleSignature(5);
  const confirm = async (body: unknown = { signature: SIGNATURE, lastValidBlockHeight: LAST_VALID }) =>
    answerOf(await (await loadRoute("swap/confirm")).POST(postRequest("/api/swap/confirm", body)));

  it("reads the signature of a swap the wallet sent until it is confirmed, and sends nothing", async () => {
    let polls = 0;
    const { calls } = installUpstreams({
      [HOSTS.solanaRpc]: fakeRpc({
        getSignatureStatuses: () => (++polls < 3 ? NOT_SEEN : CONFIRMED),
        getBlockHeight: () => BEFORE_EXPIRY,
      }),
    });

    expect(await confirm()).toMatchObject({ status: 200, body: { signature: SIGNATURE } });
    const methods = calls.map((call) => JSON.parse(call.body ?? "{}").method);
    expect(new Set(methods)).toEqual(new Set(["getSignatureStatuses", "getBlockHeight"]));
  });

  it.each([
    [
      "the swap fails on the network",
      {
        getBlockHeight: () => BEFORE_EXPIRY,
        getSignatureStatuses: () => ({
          result: { value: [{ confirmationStatus: "confirmed", err: { InstructionError: [5, { Custom: 6001 }] } }] },
        }),
      },
      422,
      /failed on the network/,
    ],
    [
      "the swap is never seen before the wait ends",
      { getSignatureStatuses: () => NOT_SEEN, getBlockHeight: () => BEFORE_EXPIRY },
      503,
      /not confirmed yet\. It may still land\. Check the signature/,
    ],
    [
      "the chain passes the last valid block height and the swap was never seen",
      { getSignatureStatuses: () => NOT_SEEN, getBlockHeight: () => AFTER_EXPIRY },
      422,
      /expired before it landed\. It was not executed, so it is safe to try again/,
    ],
  ])("answers the signature to check when %s", async (_name, methods, status, message) => {
    installUpstreams({ [HOSTS.solanaRpc]: fakeRpc(methods) });
    const answer = await confirm();
    expect(answer.status).toBe(status);
    expect(answer.body).toMatchObject({ signature: SIGNATURE });
    expect((answer.body as { message: string }).message).toMatch(message);
  });

  it("refuses a block height far past the chain's before it polls, so one call cannot hold the server for the whole timeout", async () => {
    const { calls } = installUpstreams({
      [HOSTS.solanaRpc]: fakeRpc({ getBlockHeight: () => BEFORE_EXPIRY, getSignatureStatuses: () => NOT_SEEN }),
    });
    const answer = await confirm({ signature: SIGNATURE, lastValidBlockHeight: LAST_VALID - 1 + 301 });
    expect(answer).toMatchObject({ status: 400, body: { signature: SIGNATURE } });
    expect(calls.map((call) => JSON.parse(call.body ?? "{}").method)).toEqual(["getBlockHeight"]);
    const edge = await confirm({ signature: SIGNATURE, lastValidBlockHeight: LAST_VALID - 1 + 300 });
    expect(edge.status).toBe(503);
  });

  it("says the swap may have been sent when the block height cannot be read", async () => {
    installUpstreams({ [HOSTS.solanaRpc]: fakeRpc({}) });
    const answer = await confirm();
    expect(answer).toMatchObject({ status: 503, body: { signature: SIGNATURE } });
    expect((answer.body as { message: string }).message).toMatch(/may have been sent/);
  });

  it.each([
    ["no signature", { lastValidBlockHeight: LAST_VALID }],
    ["a signature that is not one", { signature: "nope", lastValidBlockHeight: LAST_VALID }],
    ["no block height", { signature: SIGNATURE }],
  ])("refuses %s before it asks the RPC", async (_name, body) => {
    const { calls } = installUpstreams({ [HOSTS.solanaRpc]: fakeRpc({}) });
    expect(await confirm(body)).toMatchObject({ status: 400, body: { error: "invalid_body" } });
    expect(calls).toEqual([]);
  });
});

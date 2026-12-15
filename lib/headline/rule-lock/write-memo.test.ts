import { beforeEach, describe, expect, it, vi } from "vitest";
import { describeError } from "@/lib/api/errors/describe-error";
import { parseConfig } from "@/lib/config/config";
import { RpcError } from "@/lib/solana/rpc";
import { reportEnv } from "@/tests/support/report-env";
import { confirmMemo, MemoWriteError } from "./write-memo";

vi.mock("server-only", () => ({}));
vi.mock("node:timers/promises", () => ({ setTimeout: () => Promise.resolve() }));
/** The RPC's answers in order, a thrown error for a refusal; a plain function, so a refusal is the code's to handle. */
const answers: unknown[] = [];
let calls = 0;
vi.mock("@/lib/solana/rpc", async (original) => ({
  ...(await original<typeof import("@/lib/solana/rpc")>()),
  rpcCall: () => {
    calls += 1;
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  },
}));

const app = parseConfig(reportEnv);
const config = {
  ...app,
  lock: { signerKey: [], memoProgram: "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr", confirmSeconds: 1 },
};
const status = (confirmationStatus: string | null, err: unknown = null) => ({ value: [{ confirmationStatus, err }] });
const BUSY = new RpcError("The Solana RPC answered HTTP 429.");
/** Each look at the clock moves it past half of the one-second wait: the first poll fails and the second look ends the wait. */
const DEADLINE_STEP_MS = 600;

beforeEach(() => {
  answers.length = 0;
  calls = 0;
});

describe("confirmMemo", () => {
  it("asks again after a status read the RPC refused, and confirms the memo", async () => {
    answers.push(BUSY, status("processed"), status("confirmed"));
    await expect(confirmMemo("sig", config)).resolves.toBe("sig");
    expect(calls).toBe(3);
  });

  it("says the network refused the memo when its status carries an error", async () => {
    answers.push(status(null, { InstructionError: [0, "Custom"] }));
    await expect(confirmMemo("sig", config)).rejects.toThrow("The network refused the memo transaction.");
  });

  it("names the last refusal when the memo is not confirmed in time", async () => {
    let now = 0;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => (now += DEADLINE_STEP_MS));
    answers.push(BUSY);
    const failure = await confirmMemo("sig", config).catch((error: unknown) => error);
    clock.mockRestore();
    expect(failure).toBeInstanceOf(MemoWriteError);
    expect((failure as Error).message).toBe(
      "The memo was not confirmed in time. The last status read failed: The Solana RPC answered HTTP 429.",
    );
  });
});

describe("describeError", () => {
  it("logs an RPC failure with its code and message, not as a bare Error", () => {
    expect(describeError(new RpcError("Too many requests", 429))).toBe("Solana RPC error 429: Too many requests");
    expect(describeError(BUSY)).toBe("Solana RPC error: The Solana RPC answered HTTP 429.");
  });
});

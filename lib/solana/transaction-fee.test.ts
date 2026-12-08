import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type AppConfig, parseConfig } from "@/lib/config";
import { rpcTransactionBody } from "@/lib/report/ingest/test-fixtures";
import { reportEnv } from "@/lib/test/report-env";
import { sampleSignature } from "@/lib/test/solana-samples";
import { readNetworkFee } from "./transaction-fee";
import { writeTransactionFixture } from "./transaction-fixtures";

const live: AppConfig = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake" });
const demo: AppConfig = parseConfig(reportEnv);
const RETRIES = live.solanaRpc.retries;
const rateLimited = () => new Response("{}", { status: 429 });
const withFee = (fee: number) => () => new Response(JSON.stringify(rpcTransactionBody(fee)));

// The cache is per process and keyed by signature: each test reads its own signature.
let seed = 0;
const nextSignature = () => sampleSignature(++seed);

/** The RPC answers with these in order, then with the last one again. */
function rpcAnswers(...answers: (() => Response)[]) {
  let call = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => (answers[Math.min(call++, answers.length - 1)] as () => Response)()),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("readNetworkFee", () => {
  it("asks the RPC for a version 1 transaction and returns meta.fee as text", async () => {
    const signature = nextSignature();
    rpcAnswers(withFee(5000));
    await expect(readNetworkFee(signature, live)).resolves.toEqual({ status: "read", lamports: "5000" });
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(String(url)).toBe(live.solanaRpcUrl);
    expect(JSON.parse(String(init?.body))).toMatchObject({
      method: "getTransaction",
      params: [signature, { maxSupportedTransactionVersion: 1 }],
    });
  });

  it("retries a rate limit with a pause and returns the fee once the RPC answers", async () => {
    rpcAnswers(rateLimited, rateLimited, withFee(5000));
    await expect(readNetworkFee(nextSignature(), live)).resolves.toEqual({ status: "read", lamports: "5000" });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("gives up after the configured retries on a permanent rate limit or timeout, and says the RPC limited it", async () => {
    rpcAnswers(rateLimited);
    await expect(readNetworkFee(nextSignature(), live)).resolves.toEqual({ status: "rpc_limited" });
    expect(fetch).toHaveBeenCalledTimes(1 + RETRIES);

    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new DOMException("timed out", "TimeoutError"))),
    );
    await expect(readNetworkFee(nextSignature(), live)).resolves.toEqual({ status: "rpc_limited" });
    expect(fetch).toHaveBeenCalledTimes(1 + RETRIES);
  });

  it("makes no call once the deadline of the report has passed", async () => {
    rpcAnswers(withFee(5000));
    await expect(readNetworkFee(nextSignature(), live, { deadlineMs: Date.now() - 1 })).resolves.toEqual({
      status: "rpc_limited",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["a pruned transaction", () => new Response(JSON.stringify(rpcTransactionBody(null)))],
    ["an answer of another shape", () => new Response(JSON.stringify({ result: { meta: { fee: "5000" } } }))],
    ["a server error", () => new Response("{}", { status: 500 })],
  ])("is not_read for %s, without a retry", async (_name, answer) => {
    rpcAnswers(answer);
    await expect(readNetworkFee(nextSignature(), live)).resolves.toEqual({ status: "not_read" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps a fee it read, and asks again for a fee it could not read", async () => {
    const signature = nextSignature();
    rpcAnswers(rateLimited, rateLimited, rateLimited, withFee(7000));
    await expect(readNetworkFee(signature, live)).resolves.toEqual({ status: "rpc_limited" });
    await expect(readNetworkFee(signature, live)).resolves.toEqual({ status: "read", lamports: "7000" });
    await expect(readNetworkFee(signature, live)).resolves.toEqual({ status: "read", lamports: "7000" });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("reads the recorded transaction in demo mode and never calls the network", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "fee-"));
    try {
      const signature = nextSignature();
      await writeTransactionFixture(signature, rpcTransactionBody(7000), dir);
      vi.stubGlobal("fetch", vi.fn());
      await expect(readNetworkFee(signature, demo, { fixturesDir: dir })).resolves.toEqual({
        status: "read",
        lamports: "7000",
      });
      await expect(readNetworkFee(nextSignature(), demo, { fixturesDir: dir })).resolves.toEqual({
        status: "not_read",
      });
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      await rm(dir, { recursive: true });
    }
  });
});

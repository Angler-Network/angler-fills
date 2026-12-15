import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type AppConfig, parseConfig } from "@/lib/config/config";
import { rpcTransactionBody } from "@/tests/support/report-fixtures";
import { reportEnv } from "@/tests/support/report-env";
import { sampleSignature } from "@/tests/support/solana-samples";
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
    await expect(readNetworkFee(signature, live)).resolves.toEqual({
      status: "read",
      lamports: "5000",
      tokenChanges: [],
      signatureCount: null,
      readAt: expect.any(Number),
    });
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(String(url)).toBe(live.solanaRpcUrl);
    expect(JSON.parse(String(init?.body))).toMatchObject({
      method: "getTransaction",
      params: [signature, { maxSupportedTransactionVersion: 1 }],
    });
  });

  it("reads the transaction's signature count, which gives the base fee", async () => {
    rpcAnswers(() => new Response(JSON.stringify(rpcTransactionBody(14_452, undefined, ["sig-a", "sig-b"]))));
    await expect(readNetworkFee(nextSignature(), live)).resolves.toMatchObject({
      status: "read",
      lamports: "14452",
      signatureCount: 2,
    });
  });

  it("reads what the transaction changed in each owner's token balances, in base units", async () => {
    const held = (owner: string, mint: string, amount: string) => ({ owner, mint, amount, decimals: 6 });
    rpcAnswers(
      () =>
        new Response(
          JSON.stringify(
            rpcTransactionBody(5000, {
              before: [held("W", "STOCK", "40000"), held("W", "USDC", "5000000"), held("POOL", "STOCK", "900")],
              after: [held("W", "STOCK", "24227"), held("W", "USDC", "16192513"), held("POOL", "STOCK", "16673")],
            }),
          ),
        ),
    );
    const read = await readNetworkFee(nextSignature(), live);
    expect(read).toMatchObject({ status: "read", lamports: "5000" });
    expect(read.status === "read" ? read.tokenChanges : []).toEqual(
      expect.arrayContaining([
        { owner: "W", mint: "STOCK", units: -15_773n, decimals: 6 },
        { owner: "W", mint: "USDC", units: 11_192_513n, decimals: 6 },
        { owner: "POOL", mint: "STOCK", units: 15_773n, decimals: 6 },
      ]),
    );
  });

  it("keeps the fee when a token balance entry is malformed, and reads no token changes", async () => {
    const body = rpcTransactionBody(5000);
    rpcAnswers(
      () =>
        new Response(
          JSON.stringify({
            ...body,
            result: {
              ...body.result,
              meta: { fee: 5000, postTokenBalances: [{ mint: "STOCK", uiTokenAmount: { amount: "-1" } }] },
            },
          }),
        ),
    );
    await expect(readNetworkFee(nextSignature(), live)).resolves.toEqual({
      status: "read",
      lamports: "5000",
      tokenChanges: [],
      signatureCount: null,
      readAt: expect.any(Number),
    });
  });

  it("retries a rate limit with a pause and returns the fee once the RPC answers", async () => {
    rpcAnswers(rateLimited, rateLimited, withFee(5000));
    await expect(readNetworkFee(nextSignature(), live)).resolves.toEqual({
      status: "read",
      lamports: "5000",
      tokenChanges: [],
      signatureCount: null,
      readAt: expect.any(Number),
    });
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

  it.each([
    ["a pruned transaction", () => new Response(JSON.stringify(rpcTransactionBody(null))), "not_read", 1],
    ["a server error, tried again", () => new Response("{}", { status: 503 }), "rpc_limited", 1 + RETRIES],
    ["a refused call (403), not tried again", () => new Response("{}", { status: 403 }), "rpc_limited", 1],
    [
      "an error body, not tried again",
      () => new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32005, message: "limit" } })),
      "rpc_limited",
      1,
    ],
    [
      "an answer of another shape, not tried again",
      () => new Response(JSON.stringify({ result: { meta: { fee: "5000" } } })),
      "rpc_limited",
      1,
    ],
  ])("is %s", async (_name, answer, status, calls) => {
    rpcAnswers(answer);
    await expect(readNetworkFee(nextSignature(), live)).resolves.toEqual({ status });
    expect(fetch).toHaveBeenCalledTimes(calls);
  });

  it("counts a dropped connection as a read the RPC did not serve", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("fetch failed"))),
    );
    await expect(readNetworkFee(nextSignature(), live)).resolves.toEqual({ status: "rpc_limited" });
  });

  it("never lets a call run past the deadline of the report, and makes none after it", async () => {
    rpcAnswers(withFee(5000));
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const deadlineMs = Date.now() + 700;
    await readNetworkFee(nextSignature(), live, { budget: { deadlineMs, exhausted: false } });
    expect(timeout.mock.calls[0]?.[0]).toBeLessThanOrEqual(700);
    expect(timeout.mock.calls[0]?.[0]).toBeLessThan(live.upstreamTimeoutMs);
    timeout.mockRestore();

    vi.mocked(fetch).mockClear();
    await expect(
      readNetworkFee(nextSignature(), live, { budget: { deadlineMs: Date.now() - 1, exhausted: false } }),
    ).resolves.toEqual({ status: "rpc_limited" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("goes on with the next transactions after one read the RPC limited on every try, and keeps the fees it read", async () => {
    const budget = { deadlineMs: Date.now() + 60_000, exhausted: false };
    const limited = nextSignature();
    const next = nextSignature();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) =>
        String(init?.body).includes(limited) ? rateLimited() : withFee(7000)(),
      ),
    );
    await expect(readNetworkFee(limited, live, { budget })).resolves.toEqual({ status: "rpc_limited" });
    expect(budget.exhausted).toBe(false);
    await expect(readNetworkFee(next, live, { budget })).resolves.toMatchObject({ status: "read", lamports: "7000" });
  });

  it("makes no call for the rest of the report after more reads than the concurrency failed in a row", async () => {
    const budget = { deadlineMs: Date.now() + 60_000, exhausted: false };
    rpcAnswers(rateLimited);
    for (let failed = 0; failed <= live.solanaRpc.concurrency; failed++) {
      await expect(readNetworkFee(nextSignature(), live, { budget })).resolves.toEqual({ status: "rpc_limited" });
    }
    expect(budget.exhausted).toBe(true);
    vi.mocked(fetch).mockClear();
    await expect(readNetworkFee(nextSignature(), live, { budget })).resolves.toEqual({ status: "rpc_limited" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("counts the reads in a row again after a read the RPC served", async () => {
    const budget = { deadlineMs: Date.now() + 60_000, exhausted: false };
    const limited = Array.from({ length: live.solanaRpc.concurrency }, nextSignature);
    const served = nextSignature();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) =>
        String(init?.body).includes(served) ? withFee(1)() : rateLimited(),
      ),
    );
    for (const signature of [...limited, served, ...limited.map(() => nextSignature())]) {
      await readNetworkFee(signature, live, { budget });
    }
    expect(budget.exhausted).toBe(false);
  });

  it("makes no call for the rest of the report after a read the RPC refused", async () => {
    const budget = { deadlineMs: Date.now() + 60_000, exhausted: false };
    rpcAnswers(() => new Response("{}", { status: 403 }));
    await expect(readNetworkFee(nextSignature(), live, { budget })).resolves.toEqual({ status: "rpc_limited" });
    expect(budget.exhausted).toBe(true);
    vi.mocked(fetch).mockClear();
    await expect(readNetworkFee(nextSignature(), live, { budget })).resolves.toEqual({ status: "rpc_limited" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads a transaction the RPC let time out on its first try, with the next try", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"))
        .mockImplementation(async () => withFee(5000)()),
    );
    await expect(readNetworkFee(nextSignature(), live)).resolves.toMatchObject({ status: "read", lamports: "5000" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps a fee it read, and asks again for a fee it could not read", async () => {
    const signature = nextSignature();
    rpcAnswers(rateLimited, rateLimited, rateLimited, withFee(7000));
    await expect(readNetworkFee(signature, live)).resolves.toEqual({ status: "rpc_limited" });
    await expect(readNetworkFee(signature, live)).resolves.toEqual({
      status: "read",
      lamports: "7000",
      tokenChanges: [],
      signatureCount: null,
      readAt: expect.any(Number),
    });
    await expect(readNetworkFee(signature, live)).resolves.toEqual({
      status: "read",
      lamports: "7000",
      tokenChanges: [],
      signatureCount: null,
      readAt: expect.any(Number),
    });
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
        tokenChanges: [],
        signatureCount: null,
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

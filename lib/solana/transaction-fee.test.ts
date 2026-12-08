import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type AppConfig, parseConfig } from "@/lib/config";
import { rpcTransactionBody } from "@/lib/report/ingest/test-fixtures";
import { reportEnv } from "@/lib/test/report-env";
import { sampleSignature } from "@/lib/test/solana-samples";
import { readTransactionFacts } from "./transaction-fee";
import { writeTransactionFixture } from "./transaction-fixtures";

const live: AppConfig = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fakefakefakefake" });
const demo: AppConfig = parseConfig(reportEnv);
const signature = sampleSignature(1);
const NO_PAUSE = { retryDelayMs: 0 };

afterEach(() => vi.unstubAllGlobals());

function answer(body: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

describe("readTransactionFacts", () => {
  it("asks the RPC for a version 1 transaction with the configured timeout and returns meta.fee as text", async () => {
    answer(rpcTransactionBody(5000));
    await expect(readTransactionFacts(signature, live, NO_PAUSE)).resolves.toMatchObject({ feeLamports: "5000" });
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(String(url)).toBe(live.solanaRpcUrl);
    expect(JSON.parse(String(init?.body))).toMatchObject({
      method: "getTransaction",
      params: [signature, { maxSupportedTransactionVersion: 1 }],
    });
  });

  it("reads what the transaction changed in each owner's token balances, in base units", async () => {
    const held = (owner: string, mint: string, amount: string) => ({ owner, mint, amount, decimals: 6 });
    answer(
      rpcTransactionBody(5000, {
        before: [held("W", "STOCK", "40000"), held("W", "USDC", "5000000"), held("POOL", "STOCK", "900")],
        after: [held("W", "STOCK", "24227"), held("W", "USDC", "16192513"), held("POOL", "STOCK", "16673")],
      }),
    );
    const facts = await readTransactionFacts(signature, live, NO_PAUSE);
    expect(facts?.tokenChanges).toEqual(
      expect.arrayContaining([
        { owner: "W", mint: "STOCK", units: -15_773n, decimals: 6 },
        { owner: "W", mint: "USDC", units: 11_192_513n, decimals: 6 },
        { owner: "POOL", mint: "STOCK", units: 15_773n, decimals: 6 },
      ]),
    );
  });

  it("keeps the fee when a token balance entry is malformed, and reads no token changes", async () => {
    const body = rpcTransactionBody(5000);
    answer({
      ...body,
      result: {
        ...body.result,
        meta: { fee: 5000, postTokenBalances: [{ mint: "STOCK", uiTokenAmount: { amount: "-1" } }] },
      },
    });
    await expect(readTransactionFacts(signature, live, NO_PAUSE)).resolves.toEqual({
      feeLamports: "5000",
      tokenChanges: [],
    });
  });

  it.each([
    ["a pruned transaction", () => answer(rpcTransactionBody(null))],
    ["a rate limit", () => answer({ error: "slow down" }, 429)],
    ["an answer of another shape", () => answer({ result: { meta: { fee: "5000" } } })],
    [
      "a network failure",
      () =>
        vi.stubGlobal(
          "fetch",
          vi.fn(async () => Promise.reject(new Error("down"))),
        ),
    ],
  ])("is null for %s, so the report shows the fee as unavailable", async (_name, arrange) => {
    arrange();
    await expect(readTransactionFacts(signature, live, NO_PAUSE)).resolves.toBeNull();
  });

  it("tries once more after a rate limit and after a timeout, then gives up", async () => {
    const answers = [
      () => new Response("{}", { status: 429 }),
      () => new Response(JSON.stringify(rpcTransactionBody(5000))),
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => answers.shift()?.()),
    );
    await expect(readTransactionFacts(signature, live, NO_PAUSE)).resolves.toMatchObject({ feeLamports: "5000" });

    const timeout = () => Promise.reject(new DOMException("timed out", "TimeoutError"));
    vi.stubGlobal("fetch", vi.fn(timeout));
    await expect(readTransactionFacts(signature, live, NO_PAUSE)).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 500 })),
    );
    await expect(readTransactionFacts(signature, live, NO_PAUSE)).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reads the recorded transaction in demo mode and never calls the network", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "fee-"));
    try {
      await writeTransactionFixture(signature, rpcTransactionBody(7000), dir);
      vi.stubGlobal("fetch", vi.fn());
      await expect(readTransactionFacts(signature, demo, { fixturesDir: dir })).resolves.toMatchObject({
        feeLamports: "7000",
      });
      await expect(readTransactionFacts(sampleSignature(2), demo, { fixturesDir: dir })).resolves.toBeNull();
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      await rm(dir, { recursive: true });
    }
  });
});

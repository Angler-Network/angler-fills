import { afterEach, describe, expect, it, vi } from "vitest";
import { type AppConfig, parseConfig } from "@/lib/config";
import { coingeckoGet, fetchPublic } from "./client";
import { CoingeckoError } from "./errors";
import { z } from "zod";
import { reportEnv } from "@/lib/test/report-env";

const KEY = "fakefakefakefakefake";
const env = { ...reportEnv, COINGECKO_API_KEY: KEY, COINGECKO_TIMEOUT_MS: "2500" };
const config: AppConfig = parseConfig(env);
const POOL = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const request = { path: `/onchain/networks/solana/pools/${POOL}`, query: { include: "dex" } };
const schema = z.object({ ok: z.boolean() });

function respond(status: number, body: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body, { status })),
  );
}

async function failure(run: () => Promise<unknown>): Promise<CoingeckoError> {
  try {
    await run();
  } catch (error) {
    if (error instanceof CoingeckoError) return error;
    throw error;
  }
  throw new Error("expected the call to fail");
}

afterEach(() => vi.unstubAllGlobals());

describe("coingeckoGet", () => {
  it("sends the key in the header, not in the url, with the configured cache time", async () => {
    respond(200, JSON.stringify({ ok: true }));
    await expect(coingeckoGet(request, schema, config)).resolves.toEqual({ ok: true });
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(String(url)).toBe(`https://pro.example.test/api/v3/onchain/networks/solana/pools/${POOL}?include=dex`);
    expect(String(url)).not.toContain(KEY);
    expect(init).toMatchObject({ headers: { "x-cg-pro-api-key": KEY }, next: { revalidate: 60 } });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("fails with a timeout error when Coingecko does not answer in time", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new DOMException("The operation timed out.", "TimeoutError"))),
    );
    const error = await failure(() => coingeckoGet(request, schema, config));
    expect(error).toMatchObject({ kind: "timeout", endpoint: request.path });
    expect(error.message).toContain("2500 ms");
  });

  it("gives a 429 its own error kind", async () => {
    respond(429, JSON.stringify({ status: { error_message: "Too many requests" } }));
    expect(await failure(() => coingeckoGet(request, schema, config))).toMatchObject({
      kind: "rate_limit",
      status: 429,
    });
  });

  it("names status and endpoint in the error, and drops a key the server echoes back", async () => {
    respond(401, JSON.stringify({ status: { error_message: `Invalid key ${KEY}` } }));
    const error = await failure(() => coingeckoGet(request, schema, config));
    expect(error).toMatchObject({ kind: "http", status: 401, endpoint: request.path });
    expect(error.message).toContain("401");
    expect(error.message).not.toContain(KEY);
  });

  it("does not return a 200 body that contains the key", async () => {
    respond(200, JSON.stringify({ ok: true, echo: KEY }));
    const error = await failure(() => coingeckoGet(request, schema, config));
    expect(error.message).not.toContain(KEY);
  });

  it("keeps the key out of network and schema errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError(`fetch failed for ${KEY}`))),
    );
    const network = await failure(() => coingeckoGet(request, schema, config));
    expect(network.kind).toBe("network");
    expect(network.message).not.toContain(KEY);

    respond(200, JSON.stringify({ ok: "yes" }));
    const shape = await failure(() => coingeckoGet(request, schema, config));
    expect(shape.kind).toBe("schema");
    expect(shape.message).not.toContain(KEY);
  });
});

describe("fetchPublic", () => {
  it("calls the public base url without the onchain prefix and sends no key", async () => {
    respond(200, JSON.stringify({ ok: true }));
    await expect(fetchPublic(request, config)).resolves.toEqual({ ok: true });
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(String(url)).toBe(`https://public.example.test/api/v2/networks/solana/pools/${POOL}?include=dex`);
    expect(init?.headers).toEqual({ accept: "application/json" });
  });

  it("gives a 429 its own error kind", async () => {
    respond(429, "{}");
    expect(await failure(() => fetchPublic(request, config))).toMatchObject({ kind: "rate_limit", status: 429 });
  });
});

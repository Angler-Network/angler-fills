import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AppConfig, parseConfig } from "@/lib/config/config";
import { coingeckoGet, fetchPublic } from "./client";
import { CoingeckoError } from "./errors";
import { collectReadTime } from "./read-time";
import { resetSiteLimit, SiteLimitError } from "./site-limit";
import { z } from "zod";
import { reportEnv } from "@/tests/support/report-env";

const KEY = "fakefakefakefakefake";
const env = { ...reportEnv, COINGECKO_API_KEY: KEY, COINGECKO_TIMEOUT_MS: "2500" };
let config: AppConfig;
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

beforeEach(() => {
  config = parseConfig(env);
  resetSiteLimit();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("coingeckoGet", () => {
  it("sends the key in the header, not in the url, and never uses the Next data cache", async () => {
    respond(200, JSON.stringify({ ok: true }));
    await expect(coingeckoGet(request, schema, config)).resolves.toEqual({ ok: true });
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(String(url)).toBe(`https://pro.example.test/api/v3/onchain/networks/solana/pools/${POOL}?include=dex`);
    expect(String(url)).not.toContain(KEY);
    expect(init).toMatchObject({ headers: { "x-cg-pro-api-key": KEY }, cache: "no-store" });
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

describe("the answer cache", () => {
  const sentAt = (time: string) => new Response(JSON.stringify({ ok: true }), { headers: { date: time } });

  it("serves an answer inside the cache time with the time Coingecko sent it, and waits for a new one after it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-11T21:00:00Z"));
    const answers = [sentAt("Fri, 11 Dec 2026 21:00:00 GMT"), sentAt("Fri, 11 Dec 2026 21:05:00 GMT")];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => answers.shift() as Response),
    );
    const readAt = async () =>
      (await collectReadTime(() => coingeckoGet(request, schema, config))).upstreamReadAt?.toISOString();

    expect(await readAt()).toBe("2026-12-11T21:00:00.000Z");
    vi.setSystemTime(new Date("2026-12-11T21:00:59Z"));
    expect(await readAt()).toBe("2026-12-11T21:00:00.000Z");
    expect(fetch).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date("2026-12-11T21:05:00Z"));
    expect(await readAt()).toBe("2026-12-11T21:05:00.000Z");
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("fetchPublic", () => {
  const urls = {
    publicBaseUrl: reportEnv.COINGECKO_PUBLIC_BASE_URL,
    publicApiBaseUrl: reportEnv.COINGECKO_PUBLIC_API_BASE_URL,
  };

  it("calls the public base url without the onchain prefix and sends no key", async () => {
    respond(200, JSON.stringify({ ok: true }));
    await expect(fetchPublic(request, urls, config)).resolves.toEqual({ ok: true });
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(String(url)).toBe(`https://public.example.test/api/v2/networks/solana/pools/${POOL}?include=dex`);
    expect(init?.headers).toEqual({ accept: "application/json" });
  });

  it("gives a 429 its own error kind", async () => {
    respond(429, "{}");
    expect(await failure(() => fetchPublic(request, urls, config))).toMatchObject({ kind: "rate_limit", status: 429 });
  });
});

describe("the site-wide call limit", () => {
  const other = { path: `/onchain/networks/solana/pools/${POOL}/ohlcv/minute`, query: {} };
  const third = { path: `/onchain/networks/solana/pools/${POOL}/trades`, query: {} };

  it("counts a call once when it goes upstream, never when the cache answers, and refuses the next before any fetch", async () => {
    config = parseConfig({ ...env, COINGECKO_MAX_CALLS_PER_MINUTE: "2", COINGECKO_CACHE_SECONDS: "60" });
    respond(200, JSON.stringify({ ok: true }));
    await coingeckoGet(request, schema, config);
    await coingeckoGet(request, schema, config);
    await coingeckoGet(request, schema, config);
    expect(fetch).toHaveBeenCalledTimes(1);
    await coingeckoGet(other, schema, config);
    expect(fetch).toHaveBeenCalledTimes(2);

    const refused = await failure(() => coingeckoGet(third, schema, config));
    expect(refused).toBeInstanceOf(SiteLimitError);
    expect(refused).toMatchObject({ kind: "rate_limit" });
    expect(fetch).toHaveBeenCalledTimes(2);
    await expect(coingeckoGet(request, schema, config)).resolves.toEqual({ ok: true });
  });
});

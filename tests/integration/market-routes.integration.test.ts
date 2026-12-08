import type { NextRequest } from "next/server";
import type { z } from "zod";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { candlesResponseSchema, poolsResponseSchema } from "@/lib/spot/api";
import { guardInputsSchema } from "@/lib/headline/arm/api";
import { mainPoolSchema, tradePricesSchema } from "@/lib/pretrade/api";
import { sampleAddress } from "@/lib/test/solana-samples";
import { JUP, JUP_POOL, SOL, USDT } from "./support/addresses";
import { COINGECKO_BASE_PATH, EXAMPLE, FAKE_COINGECKO_KEY, HOSTS, useDemoEnv, useLiveEnv } from "./support/env";
import {
  type FailureName,
  FAILURES,
  coingeckoFromFixtures,
  failureNames,
  installUpstreams,
  jsonResponse,
} from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";

type Handler = (request: NextRequest) => Response | Promise<Response>;

type MarketRoute = {
  name: string;
  path: string;
  load: () => Promise<Handler>;
  /** Recorded in the committed fixtures. */
  query: Record<string, string>;
  schema: z.ZodType;
  /** Each of these is refused before any upstream is called. */
  badQueries: Record<string, string>[];
  /** A valid query the fixtures hold no answer for: what demo mode says. */
  unrecorded: { query: Record<string, string>; status: number; error: string };
  /** What the browser gets when the upstream fails. The UI branches on these statuses. */
  failures: Record<FailureName, { status: number; error: string }>;
};

const NOT_RECORDED = sampleAddress(900);

const SPOT_FAILURES: MarketRoute["failures"] = {
  "answers 500": { status: 502, error: "Market data is unavailable right now." },
  "rate limits": { status: 429, error: "Market data is busy. Try again in a moment." },
  "times out": { status: 504, error: "Market data took too long to answer." },
  "sends a body the schema rejects": { status: 502, error: "Market data is unavailable right now." },
};

// The pre-trade routes answer 502 for a rate limit too: only the text tells the card the data is busy.
const PRETRADE_FAILURES: MarketRoute["failures"] = {
  "answers 500": { status: 502, error: "Market data is unavailable." },
  "rate limits": { status: 502, error: "Market data is busy. Try again in a moment." },
  "times out": { status: 502, error: "Market data is unavailable." },
  "sends a body the schema rejects": { status: 502, error: "Market data is unavailable." },
};

const SPOT_UNRECORDED = { status: 404, error: "Demo mode has no recording for this request." };
const PRETRADE_UNRECORDED = { status: 502, error: "Market data is unavailable." };

const ROUTES: MarketRoute[] = [
  {
    name: "spot/search",
    path: "/api/spot/search",
    load: async () => (await loadRoute("spot/search")).GET,
    query: { q: "JUP" },
    schema: poolsResponseSchema,
    badQueries: [{}, { q: "J" }, { q: "x".repeat(65) }],
    unrecorded: { query: { q: "zzzzqqqq" }, ...SPOT_UNRECORDED },
    failures: SPOT_FAILURES,
  },
  {
    name: "spot/pools",
    path: "/api/spot/pools",
    load: async () => (await loadRoute("spot/pools")).GET,
    query: { token: JUP },
    schema: poolsResponseSchema,
    badQueries: [{}, { token: "nope" }, { token: "../../etc/passwd" }],
    unrecorded: { query: { token: NOT_RECORDED }, ...SPOT_UNRECORDED },
    failures: SPOT_FAILURES,
  },
  {
    name: "spot/candles",
    path: "/api/spot/candles",
    load: async () => (await loadRoute("spot/candles")).GET,
    query: { pool: JUP_POOL, timeframe: "hour", token: "base" },
    schema: candlesResponseSchema,
    badQueries: [
      { pool: JUP_POOL, timeframe: "hour" },
      { pool: JUP_POOL, timeframe: "week", token: "base" },
      { pool: "nope", timeframe: "hour", token: "base" },
    ],
    unrecorded: { query: { pool: NOT_RECORDED, timeframe: "hour", token: "base" }, ...SPOT_UNRECORDED },
    failures: SPOT_FAILURES,
  },
  {
    name: "pretrade/pool",
    path: "/api/pretrade/pool",
    load: async () => (await loadRoute("pretrade/pool")).GET,
    query: { token: JUP },
    schema: mainPoolSchema,
    badQueries: [{}, { token: "nope" }],
    unrecorded: { query: { token: NOT_RECORDED }, ...PRETRADE_UNRECORDED },
    failures: PRETRADE_FAILURES,
  },
  {
    name: "headline/guard",
    path: "/api/headline/guard",
    load: async () => (await loadRoute("headline/guard")).GET,
    query: { token: JUP },
    schema: guardInputsSchema,
    badQueries: [{}, { token: "nope" }],
    unrecorded: { query: { token: NOT_RECORDED }, ...PRETRADE_UNRECORDED },
    failures: PRETRADE_FAILURES,
  },
  {
    name: "pretrade/prices",
    path: "/api/pretrade/prices",
    load: async () => (await loadRoute("pretrade/prices")).GET,
    query: { inputMint: SOL, outputMint: JUP },
    schema: tradePricesSchema,
    badQueries: [{ inputMint: SOL }, { inputMint: SOL, outputMint: "nope" }],
    unrecorded: { query: { inputMint: SOL, outputMint: NOT_RECORDED }, ...PRETRADE_UNRECORDED },
    failures: PRETRADE_FAILURES,
  },
];

/** The committed fixtures hold no price pair the swap card can ask for: see the last test of this file. */
const ROUTES_WITH_DEMO_ANSWER = ROUTES.filter((route) => route.name !== "pretrade/prices");

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe.each(ROUTES)("$name", (route) => {
  it("refuses bad input before it calls any upstream", async () => {
    useLiveEnv();
    const { calls } = installUpstreams({ [HOSTS.coingecko]: FAILURES["answers 500"] });
    const handler = await route.load();
    for (const query of route.badQueries) {
      const answer = await answerOf(await handler(getRequest(route.path, query)));
      expect(answer.status, JSON.stringify(query)).toBe(400);
      expect(answer.body).toEqual({ error: expect.any(String) });
    }
    expect(calls).toEqual([]);
  });

  it("says a demo request has no recording, and not that the market is down", async () => {
    useDemoEnv();
    installUpstreams({});
    const answer = await answerOf(await (await route.load())(getRequest(route.path, route.unrecorded.query)));
    expect({ status: answer.status, body: answer.body }).toEqual({
      status: route.unrecorded.status,
      body: { error: route.unrecorded.error },
    });
  });

  it.each(failureNames())("answers a fixed text when Coingecko %s, without its path or its key", async (failure) => {
    useLiveEnv();
    installUpstreams({ [HOSTS.coingecko]: FAILURES[failure] });
    const answer = await answerOf(await (await route.load())(getRequest(route.path, route.query)));
    const expected = route.failures[failure];
    expect({ status: answer.status, body: answer.body }).toEqual({
      status: expected.status,
      body: { error: expected.error },
    });
    expect(answer.text).not.toContain(FAKE_COINGECKO_KEY);
  });
});

describe("demo mode with no key", () => {
  it.each(ROUTES_WITH_DEMO_ANSWER)("$name answers from the committed fixtures and calls no network", async (route) => {
    useDemoEnv();
    const { calls } = installUpstreams({});
    const answer = await answerOf(await (await route.load())(getRequest(route.path, route.query)));
    expect(answer.status).toBe(200);
    expect(route.schema.safeParse(answer.body).success).toBe(true);
    expect(calls).toEqual([]);
  });
});

describe("the live path and the demo path", () => {
  it.each(ROUTES_WITH_DEMO_ANSWER)("$name gives the same answer from Coingecko as from the fixtures", async (route) => {
    useDemoEnv();
    installUpstreams({});
    const fromFixtures = await answerOf(await (await route.load())(getRequest(route.path, route.query)));

    vi.unstubAllEnvs();
    useLiveEnv();
    const { calls } = installUpstreams({ [HOSTS.coingecko]: coingeckoFromFixtures(COINGECKO_BASE_PATH) });
    const fromCoingecko = await answerOf(await (await route.load())(getRequest(route.path, route.query)));

    const withoutTime = ({ asOf: _asOf, ...rest }: Record<string, unknown>) => rest;
    const same = (answer: { body: unknown }) =>
      Array.isArray(answer.body) ? answer.body : withoutTime(answer.body as Record<string, unknown>);
    expect(fromCoingecko.status).toBe(200);
    expect(same(fromCoingecko)).toEqual(same(fromFixtures));
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((call) => call.headers.get("x-cg-pro-api-key") === FAKE_COINGECKO_KEY)).toBe(true);
    expect(calls.some((call) => call.url.href.includes(FAKE_COINGECKO_KEY))).toBe(false);
  });
});

describe("pretrade/prices", () => {
  const PRICES = { [JUP]: "0.2015", [USDT]: "1.0005", [SOL]: "59.7" };

  function coingeckoPrices({ url }: { url: URL }): Response {
    const addresses = decodeURIComponent(url.pathname.split("/").at(-1) ?? "").split(",");
    const known = Object.fromEntries(addresses.map((a) => [a, (PRICES as Record<string, string>)[a] ?? null]));
    return jsonResponse({ data: { attributes: { token_prices: known } } });
  }

  it("prices both tokens and SOL, and says null for a token Coingecko does not know", async () => {
    useLiveEnv();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-08T12:00:00.000Z"));
    installUpstreams({ [HOSTS.coingecko]: coingeckoPrices });
    const { GET } = await loadRoute("pretrade/prices");

    const known = await answerOf(await GET(getRequest("/api/pretrade/prices", { inputMint: USDT, outputMint: JUP })));
    expect(known.body).toEqual({
      asOf: "2026-12-08T12:00:00.000Z",
      inputPriceUsd: PRICES[USDT],
      outputPriceUsd: PRICES[JUP],
      solPriceUsd: PRICES[SOL],
      networkFeeEstimateLamports: Number(EXAMPLE["NETWORK_FEE_ESTIMATE_LAMPORTS"]),
    });

    const unknown = await answerOf(
      await GET(getRequest("/api/pretrade/prices", { inputMint: USDT, outputMint: NOT_RECORDED })),
    );
    expect(unknown.body).toMatchObject({ inputPriceUsd: PRICES[USDT], outputPriceUsd: null });
  });

  // The recorder saves one token_price file with the four demo tokens, and this route asks for the input, the output and
  // SOL only, so no pair the swap card can ask for has a fixture and demo mode shows no pre-trade cost. Re-record the
  // pairs (spot.ts records them), then remove `.fails`.
  it.fails("answers the swap card's default pair from the committed fixtures", async () => {
    useDemoEnv();
    installUpstreams({});
    const answer = await answerOf(
      await (
        await loadRoute("pretrade/prices")
      ).GET(getRequest("/api/pretrade/prices", { inputMint: SOL, outputMint: JUP })),
    );
    expect(answer.status).toBe(200);
    expect(tradePricesSchema.safeParse(answer.body).success).toBe(true);
  });
});

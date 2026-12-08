import { readFileSync } from "node:fs";
import path from "node:path";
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
  /** The text of a Coingecko 404: what was not found, by route. */
  notFound: string;
  /** What the browser gets when the upstream fails. The UI branches on these statuses. */
  failures: Record<FailureName, { status: number; error: string }>;
  /**
   * The routes of one family share one error mapper, so the whole failure matrix runs on one route of each family.
   * The others run "answers 500" only, which still fails a route that forgot the mapper.
   */
  fullFailureMatrix?: boolean;
};

const NOT_RECORDED = sampleAddress(900);

// Cloudflare replaces an origin 502 or 504 with its own page and drops our JSON: a failed upstream answers 503.
const NO_ANSWER = "The market data service did not answer. Try again in a moment.";
const FAILURES_ANSWERED: MarketRoute["failures"] = {
  "answers 500": { status: 503, error: NO_ANSWER },
  "rate limits": { status: 429, error: "Market data is busy. Try again in a moment." },
  "times out": { status: 503, error: "The market data service took too long to answer. Try again in a moment." },
  "sends a body the schema rejects": { status: 503, error: NO_ANSWER },
};

const UNRECORDED = { status: 404, error: "Demo mode has no recording for this request." };

const ROUTES: MarketRoute[] = [
  {
    name: "spot/search",
    notFound: "No pool found for this token.",
    path: "/api/spot/search",
    load: async () => (await loadRoute("spot/search")).GET,
    query: { q: "JUP" },
    schema: poolsResponseSchema,
    badQueries: [{}, { q: "J" }, { q: "x".repeat(65) }],
    unrecorded: { query: { q: "zzzzqqqq" }, ...UNRECORDED },
    failures: FAILURES_ANSWERED,
  },
  {
    name: "spot/pools",
    notFound: "No pool found for this token.",
    path: "/api/spot/pools",
    load: async () => (await loadRoute("spot/pools")).GET,
    query: { token: JUP },
    schema: poolsResponseSchema,
    badQueries: [{}, { token: "nope" }, { token: "../../etc/passwd" }],
    unrecorded: { query: { token: NOT_RECORDED }, ...UNRECORDED },
    failures: FAILURES_ANSWERED,
    fullFailureMatrix: true,
  },
  {
    name: "spot/candles",
    notFound: "No candles for this pool.",
    path: "/api/spot/candles",
    load: async () => (await loadRoute("spot/candles")).GET,
    query: { pool: JUP_POOL, timeframe: "hour", token: "base" },
    schema: candlesResponseSchema,
    badQueries: [
      { pool: JUP_POOL, timeframe: "hour" },
      { pool: JUP_POOL, timeframe: "week", token: "base" },
      { pool: "nope", timeframe: "hour", token: "base" },
    ],
    unrecorded: { query: { pool: NOT_RECORDED, timeframe: "hour", token: "base" }, ...UNRECORDED },
    failures: FAILURES_ANSWERED,
  },
  {
    name: "pretrade/pool",
    notFound: "No pool data for this pool.",
    path: "/api/pretrade/pool",
    load: async () => (await loadRoute("pretrade/pool")).GET,
    query: { token: JUP },
    schema: mainPoolSchema,
    badQueries: [{}, { token: "nope" }],
    unrecorded: { query: { token: NOT_RECORDED }, ...UNRECORDED },
    failures: FAILURES_ANSWERED,
  },
  {
    name: "headline/guard",
    notFound: "No pool found for this token.",
    path: "/api/headline/guard",
    load: async () => (await loadRoute("headline/guard")).GET,
    query: { token: JUP },
    schema: guardInputsSchema,
    badQueries: [{}, { token: "nope" }],
    unrecorded: { query: { token: NOT_RECORDED }, ...UNRECORDED },
    failures: FAILURES_ANSWERED,
  },
  {
    name: "pretrade/prices",
    notFound: "No price for this token.",
    path: "/api/pretrade/prices",
    load: async () => (await loadRoute("pretrade/prices")).GET,
    query: { inputMint: SOL, outputMint: JUP },
    schema: tradePricesSchema,
    badQueries: [{ inputMint: SOL }, { inputMint: SOL, outputMint: "nope" }],
    unrecorded: { query: { inputMint: SOL, outputMint: NOT_RECORDED }, ...UNRECORDED },
    failures: FAILURES_ANSWERED,
    fullFailureMatrix: true,
  },
];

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

  it("answers 404 with the text of what was not found when Coingecko answers 404", async () => {
    useLiveEnv();
    installUpstreams({ [HOSTS.coingecko]: () => jsonResponse({ status: { error_message: "not found" } }, 404) });
    const answer = await answerOf(await (await route.load())(getRequest(route.path, route.query)));
    expect({ status: answer.status, body: answer.body }).toEqual({
      status: 404,
      body: { error: route.notFound },
    });
  });

  const failureCases: FailureName[] = route.fullFailureMatrix === true ? failureNames() : ["answers 500"];

  it.each(failureCases)("answers a fixed text when Coingecko %s, without its path or its key", async (failure) => {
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

describe("the live path and the demo path", () => {
  it.each(ROUTES)(
    "$name answers the same from Coingecko as from the committed fixtures, with no key and no call",
    async (route) => {
      useDemoEnv();
      const demo = installUpstreams({});
      const fromFixtures = await answerOf(await (await route.load())(getRequest(route.path, route.query)));
      expect(fromFixtures.status).toBe(200);
      expect(route.schema.safeParse(fromFixtures.body).success).toBe(true);
      expect(demo.calls).toEqual([]);

      vi.unstubAllEnvs();
      useLiveEnv();
      const { calls } = installUpstreams({ [HOSTS.coingecko]: coingeckoFromFixtures(COINGECKO_BASE_PATH) });
      const fromCoingecko = await answerOf(await (await route.load())(getRequest(route.path, route.query)));

      // The time of the read, and where it came from, differ between the two paths: they have their own test below.
      const withoutTime = ({ asOf: _asOf, provenance: _provenance, ...rest }: Record<string, unknown>) => rest;
      const same = (answer: { body: unknown }) => withoutTime(answer.body as Record<string, unknown>);
      expect(fromCoingecko.status).toBe(200);
      expect(same(fromCoingecko)).toEqual(same(fromFixtures));
      expect(calls.length).toBeGreaterThan(0);
      expect(calls.every((call) => call.headers.get("x-cg-pro-api-key") === FAKE_COINGECKO_KEY)).toBe(true);
      expect(calls.some((call) => call.url.href.includes(FAKE_COINGECKO_KEY))).toBe(false);
    },
  );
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
});

describe("where the figures of the spot routes come from", () => {
  const spot = ROUTES.filter((route) => route.name.startsWith("spot/"));
  const NOW = new Date("2026-12-08T15:03:15.000Z");

  it.each(spot)("$name says its source and the time it read, live and in demo mode", async (route) => {
    const read = async () => {
      const answer = await answerOf(await (await route.load())(getRequest(route.path, route.query)));
      return (answer.body as { provenance: Record<string, unknown> }).provenance;
    };

    useDemoEnv();
    installUpstreams({});
    const recordedAt = JSON.parse(
      readFileSync(path.join(process.cwd(), "fixtures", "manifest.json"), "utf8"),
    ).recordedAt;
    expect(await read()).toMatchObject({ mode: "demo", readAt: recordedAt, cacheSeconds: null });

    vi.unstubAllEnvs();
    useLiveEnv();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    installUpstreams({ [HOSTS.coingecko]: coingeckoFromFixtures(COINGECKO_BASE_PATH) });
    const live = await read();
    vi.useRealTimers();
    expect(live).toMatchObject({ mode: "live", readAt: NOW.toISOString(), cacheSeconds: 60 });
    expect(live["source"]).toMatch(/^CG /);
    expect(live["endpoint"]).toMatch(/^\/onchain\//);
  });
});

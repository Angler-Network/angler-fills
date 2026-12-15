import type { NextRequest } from "next/server";
import type { z } from "zod";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { candlesResponseSchema, poolsResponseSchema } from "@/lib/spot/api";
import { guardInputsSchema } from "@/lib/headline/arm/api";
import { mainPoolSchema, tradePricesSchema } from "@/lib/pretrade/api";
import { sampleAddress } from "@/tests/support/solana-samples";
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
import { plainMintRpc } from "./support/fake-rpc";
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
  unrecorded: { query: Record<string, string>; status: number; error: string; message: string };
  /** The text of a Coingecko 404: what was not found, by route. */
  notFound: { error: string; message: string };
  /** What the browser gets when the upstream fails. The UI branches on these statuses. */
  failures: Record<FailureName, { status: number; error: string; message: string }>;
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
  "answers 500": { status: 503, error: "upstream_failed", message: NO_ANSWER },
  "rate limits": { status: 429, error: "rate_limited", message: "Market data is busy. Try again in a moment." },
  "times out": {
    status: 503,
    error: "upstream_failed",
    message: "The market data service took too long to answer. Try again in a moment.",
  },
  "sends a body the schema rejects": { status: 503, error: "upstream_failed", message: NO_ANSWER },
};

const UNRECORDED = {
  status: 404,
  error: "no_demo_data",
  message: "Demo mode has no recording for this request.",
};

const ROUTES: MarketRoute[] = [
  {
    name: "spot/search",
    notFound: { error: "no_pool", message: "No pool found for this token." },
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
    notFound: { error: "no_pool", message: "No pool found for this token." },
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
    notFound: { error: "no_candles", message: "No candles for this pool." },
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
    notFound: { error: "no_pool", message: `CoinGecko has no pool for the token ${JUP}.` },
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
    notFound: { error: "no_pool", message: "No pool found for this token." },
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
    notFound: { error: "no_price", message: "No price for this token." },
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
    const { calls } = installUpstreams({ [HOSTS.coingecko]: FAILURES["answers 500"], [HOSTS.solanaRpc]: plainMintRpc });
    const handler = await route.load();
    for (const query of route.badQueries) {
      const answer = await answerOf(await handler(getRequest(route.path, query)));
      expect(answer.status, JSON.stringify(query)).toBe(400);
      expect(answer.body).toEqual({ error: "invalid_query", message: expect.any(String), fields: expect.any(Object) });
    }
    expect(calls).toEqual([]);
  });

  it("says a demo request has no recording, and not that the market is down", async () => {
    useDemoEnv();
    installUpstreams({});
    const answer = await answerOf(await (await route.load())(getRequest(route.path, route.unrecorded.query)));
    expect({ status: answer.status, body: answer.body }).toEqual({
      status: route.unrecorded.status,
      body: { error: route.unrecorded.error, message: route.unrecorded.message },
    });
  });

  it("answers 404 with the text of what was not found when Coingecko answers 404", async () => {
    useLiveEnv();
    installUpstreams({
      [HOSTS.coingecko]: () => jsonResponse({ status: { error_message: "not found" } }, 404),
      [HOSTS.solanaRpc]: plainMintRpc,
    });
    const answer = await answerOf(await (await route.load())(getRequest(route.path, route.query)));
    expect({ status: answer.status, body: answer.body }).toEqual({
      status: 404,
      body: route.notFound,
    });
  });

  const failureCases: FailureName[] = route.fullFailureMatrix === true ? failureNames() : ["answers 500"];

  it.each(failureCases)("answers a fixed text when Coingecko %s, without its path or its key", async (failure) => {
    useLiveEnv();
    installUpstreams({ [HOSTS.coingecko]: FAILURES[failure], [HOSTS.solanaRpc]: plainMintRpc });
    const answer = await answerOf(await (await route.load())(getRequest(route.path, route.query)));
    const expected = route.failures[failure];
    expect({ status: answer.status, body: answer.body }).toEqual({
      status: expected.status,
      body: { error: expected.error, message: expected.message },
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
      const { calls } = installUpstreams({
        [HOSTS.coingecko]: coingeckoFromFixtures(COINGECKO_BASE_PATH),
        [HOSTS.solanaRpc]: plainMintRpc,
      });
      const fromCoingecko = await answerOf(await (await route.load())(getRequest(route.path, route.query)));

      // The time of the read, and where it came from, differ between the two paths: they have their own test below.
      const withoutTime = ({ asOf: _asOf, provenance: _provenance, ...rest }: Record<string, unknown>) => rest;
      const same = (answer: { body: unknown }) => withoutTime(answer.body as Record<string, unknown>);
      expect(fromCoingecko.status).toBe(200);
      expect(same(fromCoingecko)).toEqual(same(fromFixtures));
      const coingeckoCalls = calls.filter((call) => call.url.hostname === HOSTS.coingecko);
      expect(coingeckoCalls.length).toBeGreaterThan(0);
      expect(coingeckoCalls.every((call) => call.headers.get("x-cg-pro-api-key") === FAKE_COINGECKO_KEY)).toBe(true);
      expect(calls.some((call) => call.url.href.includes(FAKE_COINGECKO_KEY))).toBe(false);
    },
  );
});

describe("pretrade/prices", () => {
  const PRICES = { [JUP]: "0.2015", [USDT]: "1.0005", [SOL]: "60.29" };
  const POOL_ADDRESS = sampleAddress(60);

  /** The token pools list of a token: one pool of the token against USDC, the token as base at its price. */
  function coingeckoPools({ url }: { url: URL }): Response {
    const mint = url.pathname.split("/").at(-2) ?? "";
    const price = (PRICES as Record<string, string>)[mint];
    if (price === undefined) return jsonResponse({ status: { error_message: "not found" } }, 404);
    const token = (id: string, address: string, symbol: string) => ({
      id,
      type: "token",
      attributes: { address, name: symbol, symbol, decimals: 6, image_url: null, coingecko_coin_id: symbol },
    });
    return jsonResponse({
      data: [
        {
          id: `solana_${POOL_ADDRESS}`,
          type: "pool",
          attributes: {
            address: POOL_ADDRESS,
            name: "TOK / USDC",
            pool_created_at: null,
            base_token_price_usd: price,
            quote_token_price_usd: "1",
            reserve_in_usd: "1000000",
            volume_usd: { h24: "1000" },
          },
          relationships: {
            base_token: { data: { id: "solana_base", type: "token" } },
            quote_token: { data: { id: "solana_quote", type: "token" } },
          },
        },
      ],
      included: [token("solana_base", mint, "TOK"), token("solana_quote", sampleAddress(61), "QUOTE")],
    });
  }

  it("prices both tokens and SOL from their pools, and answers 404 for a token with no pool", async () => {
    useLiveEnv();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-08T12:00:00.000Z"));
    installUpstreams({ [HOSTS.coingecko]: coingeckoPools, [HOSTS.solanaRpc]: plainMintRpc });
    const { GET } = await loadRoute("pretrade/prices");

    const known = await answerOf(await GET(getRequest("/api/pretrade/prices", { inputMint: USDT, outputMint: JUP })));
    expect(known.body).toMatchObject({
      provenance: { source: "token pools", readAt: "2026-12-08T12:00:00.000Z", mode: "live", cacheSeconds: 60 },
      inputPriceUsd: PRICES[USDT],
      outputPriceUsd: PRICES[JUP],
      solPriceUsd: PRICES[SOL],
      networkFeeEstimateLamports: Number(EXAMPLE["NETWORK_FEE_ESTIMATE_LAMPORTS"]),
    });

    const unknown = await answerOf(
      await GET(getRequest("/api/pretrade/prices", { inputMint: USDT, outputMint: NOT_RECORDED })),
    );
    expect({ status: unknown.status, body: unknown.body }).toEqual({
      status: 404,
      body: { error: "no_price", message: "No price for this token." },
    });
  });
});

import { describe, expect, it } from "vitest";
import quoteExample from "@/tests/support/jupiter-quote.example.json";
import { poolsResponseSchema } from "@/lib/spot/api";
import { Money } from "@/lib/shared/money";
import { JUP } from "./support/addresses";
import { COINGECKO_BASE_PATH, HOSTS, useDemoEnv, useLiveEnv } from "./support/env";
import { fakeRpc } from "./support/fake-rpc";
import { coingeckoFromFixtures, installUpstreams, jsonResponse } from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";

const MULTIPLIER = "8";
const ANCHOR_USDC = 10;
const MICRO = 1_000_000;

/** JUP, as if it were a scaled UI amount token with this multiplier. Everything else is the recorded Coingecko data. */
const scaledMint = fakeRpc({
  getAccountInfo: () => ({
    result: {
      context: { slot: 1 },
      value: {
        lamports: 1,
        owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
        executable: false,
        rentEpoch: 0,
        space: 200,
        data: {
          program: "spl-token-2022",
          space: 200,
          parsed: {
            type: "mint",
            info: {
              decimals: 6,
              extensions: [
                {
                  extension: "scaledUiAmountConfig",
                  state: { multiplier: MULTIPLIER, newMultiplier: MULTIPLIER, newMultiplierEffectiveTimestamp: 0 },
                },
              ],
            },
          },
        },
      },
    },
  }),
});

/** The quote prices a raw token at `rawPrice`: ANCHOR_USDC buys ANCHOR_USDC / rawPrice raw tokens. */
const quotingRawPrice = (rawPrice: string) => () =>
  jsonResponse({ ...quoteExample, outAmount: String(Math.round((ANCHOR_USDC * MICRO) / Number(rawPrice))) });

async function spotPools(): Promise<{ status: number; body: unknown }> {
  const { GET } = await loadRoute("spot/pools");
  return answerOf(await GET(getRequest("/api/spot/pools", { token: JUP })));
}

describe("a scaled UI amount token on the spot pools route", () => {
  it("converts the pools that price a raw token and marks the others, and leaves USD figures as they are", async () => {
    useDemoEnv();
    installUpstreams({});
    const plain = poolsResponseSchema.parse((await spotPools()).body).pools;
    const first = plain[0];
    const price = first?.baseToken.address === JUP ? first.baseTokenPriceUsd : first?.quoteTokenPriceUsd;
    expect(price).toBeTruthy();

    useLiveEnv();
    installUpstreams({
      [HOSTS.coingecko]: coingeckoFromFixtures(COINGECKO_BASE_PATH),
      [HOSTS.solanaRpc]: scaledMint,
      [HOSTS.jupiter]: quotingRawPrice(price ?? "1"),
    });
    const scaled = poolsResponseSchema.parse((await spotPools()).body).pools;

    const side = (pool: (typeof plain)[number]) =>
      pool.baseToken.address === JUP ? "baseTokenPriceUsd" : "quoteTokenPriceUsd";
    expect(scaled[0]?.scaledUi?.unit).toBe("converted");
    expect(new Money(scaled[0]?.[side(scaled[0])] ?? "0").mul(MULTIPLIER).toDecimalPlaces(6).toString()).toBe(
      new Money(price ?? "0").toDecimalPlaces(6).toString(),
    );
    expect(scaled.map((pool) => [pool.reserveInUsd, pool.volumeH24Usd])).toEqual(
      plain.map((pool) => [pool.reserveInUsd, pool.volumeH24Usd]),
    );
    for (const pool of scaled) expect(pool.scaledUi?.config?.multiplier).toBe(MULTIPLIER);
  });

  it("shows nothing, and keeps Coingecko's prices, when the mint cannot be read", async () => {
    useLiveEnv();
    installUpstreams({
      [HOSTS.coingecko]: coingeckoFromFixtures(COINGECKO_BASE_PATH),
      [HOSTS.solanaRpc]: () => jsonResponse({}, 500),
    });
    const { status, body } = await spotPools();
    expect(status).toBe(200);
    const { pools } = poolsResponseSchema.parse(body);
    expect(pools.length).toBeGreaterThan(0);
    for (const pool of pools) expect(pool.scaledUi).toBeUndefined();
  });
});

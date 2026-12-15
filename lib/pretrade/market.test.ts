import { afterEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { REPORT_SOL, REPORT_USDC, reportEnv } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";
import { readMainPool, readTradePrices } from "./market";

// The mint reads of scaled tokens have their own tests: these count the calls to Coingecko.
vi.mock("@/lib/spot/pools/scaled-pricing", () => ({ readScaledPricing: async () => null }));

// Bodies shaped like the documented Coingecko onchain responses (docs.coingecko.com).
const TOKEN = sampleAddress(30);
const UNKNOWN = sampleAddress(31);
const NOW = new Date("2026-12-08T12:30:45.000Z");
// Cache off: each test stubs the network its own way.
const config = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fake-key", COINGECKO_CACHE_SECONDS: "0" });

const tokenIncluded = (id: string, address: string, symbol: string) => ({
  id,
  type: "token",
  attributes: { address, name: symbol, symbol, decimals: 6, image_url: null, coingecko_coin_id: null },
});

function poolItem(address: string, name: string, reserve: string) {
  return {
    id: `solana_${address}`,
    type: "pool",
    attributes: {
      address,
      name,
      pool_created_at: null,
      base_token_price_usd: "1",
      quote_token_price_usd: "1",
      reserve_in_usd: reserve,
      volume_usd: { h24: "1000" },
    },
    relationships: {
      base_token: { data: { id: "solana_tok", type: "token" } },
      quote_token: { data: { id: "solana_usdc", type: "token" } },
      dex: { data: { id: "orca", type: "dex" } },
    },
  };
}

function stubCoingecko(body: unknown): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => Response.json(body));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("the read time of the figures", () => {
  it("is when Coingecko sent the answer, which the fetch cache keeps with it, and not the time it was served", async () => {
    const sentAt = new Date(NOW.getTime() - 45_000);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ data: [], included: [] }, { headers: { date: sentAt.toUTCString() } })),
    );
    const answer = await readMainPool(TOKEN, config, NOW);
    expect(answer.provenance.readAt).toBe(sentAt.toISOString());
  });
});

describe("readTradePrices", () => {
  const SOL_POOL = sampleAddress(50);
  const TOKEN_POOL = sampleAddress(51);

  /** A pool of `mint` against USDC, with `mint` as the base token. */
  function poolOf(address: string, mint: string, symbol: string, priceUsd: string) {
    return {
      data: [
        {
          ...poolItem(address, `${symbol} / USDC`, "1000000"),
          attributes: {
            ...poolItem(address, "x", "1").attributes,
            name: `${symbol} / USDC`,
            base_token_price_usd: priceUsd,
          },
          relationships: {
            base_token: { data: { id: "solana_base", type: "token" } },
            quote_token: { data: { id: "solana_usdc", type: "token" } },
            dex: { data: { id: "orca", type: "dex" } },
          },
        },
      ],
      included: [
        {
          ...tokenIncluded("solana_base", mint, symbol),
          attributes: { ...tokenIncluded("x", mint, symbol).attributes, coingecko_coin_id: symbol.toLowerCase() },
        },
        {
          ...tokenIncluded("solana_usdc", REPORT_USDC, "USDC"),
          attributes: { ...tokenIncluded("x", REPORT_USDC, "USDC").attributes, coingecko_coin_id: "usd-coin" },
        },
        { id: "orca", type: "dex", attributes: { name: "Orca" } },
      ],
    };
  }

  const NEWEST_CANDLE = 1_765_232_580;
  const ohlcvBody = {
    data: {
      attributes: {
        ohlcv_list: [
          [NEWEST_CANDLE, 0.2, 0.2, 0.2, 0.2, 10],
          [NEWEST_CANDLE - 3600, 0.19, 0.2, 0.19, 0.2, 5],
        ],
      },
    },
  };

  it("prices the input, the output and SOL in their default pools, with the pool and the newest candle of each, and reads each once", async () => {
    const bodies: Record<string, unknown> = {
      [REPORT_SOL]: poolOf(SOL_POOL, REPORT_SOL, "SOL", "60.29"),
      [TOKEN]: poolOf(TOKEN_POOL, TOKEN, "TOK", "0.2015"),
    };
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      if (String(input).includes("/ohlcv/minute")) return Response.json(ohlcvBody);
      const mint = String(input).match(/tokens\/([^/]+)\/pools/)?.[1] ?? "";
      return Response.json(bodies[mint] ?? { data: [], included: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const prices = await readTradePrices(REPORT_SOL, TOKEN, config, NOW);
    expect(prices).toEqual({
      provenance: {
        source: "token pools",
        endpoint: "/onchain/networks/{network}/tokens/{token}/pools",
        readAt: "2026-12-08T12:30:45.000Z",
        mode: "live",
        cacheSeconds: 0,
        servedAt: NOW.toISOString(),
      },
      pricePools: {
        input: { address: SOL_POOL, name: "SOL / USDC", dex: "Orca", newestCandleTime: NEWEST_CANDLE },
        output: { address: TOKEN_POOL, name: "TOK / USDC", dex: "Orca", newestCandleTime: NEWEST_CANDLE },
        sol: { address: SOL_POOL, name: "SOL / USDC", dex: "Orca", newestCandleTime: NEWEST_CANDLE },
      },
      inputPriceUsd: "60.29",
      outputPriceUsd: "0.2015",
      solPriceUsd: "60.29",
      networkFeeEstimateLamports: 5000,
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("keeps the price and says the age is unknown when the pool's candles cannot be read", async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) =>
      String(input).includes("/ohlcv/")
        ? new Response("rate limited", { status: 429 })
        : Response.json(poolOf(TOKEN_POOL, TOKEN, "TOK", "0.2015")),
    );
    vi.stubGlobal("fetch", fetchMock);
    const prices = await readTradePrices(TOKEN, TOKEN, config, NOW);
    expect(prices.outputPriceUsd).toBe("0.2015");
    expect(prices.pricePools.output).toMatchObject({ address: TOKEN_POOL, newestCandleTime: null });
  });

  it("has no price and no pool for a token with no pool", async () => {
    stubCoingecko({ data: [], included: [] });
    const prices = await readTradePrices(REPORT_USDC, UNKNOWN, config, NOW);
    expect(prices).toMatchObject({
      pricePools: { input: null, output: null, sol: null },
      inputPriceUsd: null,
      outputPriceUsd: null,
      solPriceUsd: null,
    });
  });
});

describe("readMainPool", () => {
  it("takes the deepest active pool, with the report's thin-liquidity threshold", async () => {
    stubCoingecko({
      data: [poolItem(sampleAddress(40), "TOK / USDC", "250000.5"), poolItem(sampleAddress(41), "TOK / SOL", "900000")],
      included: [
        tokenIncluded("solana_tok", TOKEN, "TOK"),
        tokenIncluded("solana_usdc", REPORT_USDC, "USDC"),
        { id: "orca", type: "dex", attributes: { name: "Orca" } },
      ],
    });
    expect(await readMainPool(TOKEN, config, NOW)).toEqual({
      provenance: {
        source: "token pools",
        endpoint: "/onchain/networks/{network}/tokens/{token}/pools",
        readAt: "2026-12-08T12:30:45.000Z",
        mode: "live",
        cacheSeconds: 0,
        servedAt: NOW.toISOString(),
      },
      thinLiquidityTradeShare: "0.01",
      pool: { address: sampleAddress(41), name: "TOK / SOL", dex: "Orca", reserveInUsd: "900000" },
    });
  });

  it("has no pool for a token Coingecko lists none for", async () => {
    stubCoingecko({ data: [], included: [] });
    expect((await readMainPool(TOKEN, config, NOW)).pool).toBeNull();
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config";
import { REPORT_SOL, REPORT_USDC, reportEnv } from "@/lib/test/report-env";
import { sampleAddress } from "@/lib/test/solana-samples";
import { readMainPool, readTradePrices } from "./market";

// The mint reads of scaled tokens have their own tests: these count the calls to Coingecko.
vi.mock("@/lib/spot/scaled-pricing", () => ({ readScaledPricing: async () => null }));

// Bodies shaped like the documented Coingecko onchain responses (docs.coingecko.com).
const TOKEN = sampleAddress(30);
const UNKNOWN = sampleAddress(31);
const NOW = new Date("2026-12-08T12:30:45.000Z");
const config = parseConfig({ ...reportEnv, COINGECKO_API_KEY: "fake-key" });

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
  it("asks Coingecko once for the input, the output and SOL, and nulls a token it does not know", async () => {
    const fetchMock = stubCoingecko({
      data: {
        id: "x",
        type: "simple_token_price",
        attributes: { token_prices: { [REPORT_USDC]: "0.9998", [REPORT_SOL]: "142.5", [UNKNOWN]: null } },
      },
    });
    const prices = await readTradePrices(REPORT_USDC, UNKNOWN, config, NOW);
    expect(prices).toEqual({
      provenance: {
        source: "CG token prices",
        endpoint: "/onchain/simple/networks/{network}/token_price/{addresses}",
        readAt: "2026-12-08T12:30:45.000Z",
        mode: "live",
        cacheSeconds: 60,
      },
      inputPriceUsd: "0.9998",
      outputPriceUsd: null,
      solPriceUsd: "142.5",
      networkFeeEstimateLamports: 5000,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("readMainPool", () => {
  it("takes the first pool Coingecko lists, with the report's thin-liquidity threshold", async () => {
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
        source: "CG token pools",
        endpoint: "/onchain/networks/{network}/tokens/{token}/pools",
        readAt: "2026-12-08T12:30:45.000Z",
        mode: "live",
        cacheSeconds: 60,
      },
      thinLiquidityTradeShare: "0.01",
      pool: { address: sampleAddress(40), name: "TOK / USDC", dex: "Orca", reserveInUsd: "250000.5" },
    });
  });

  it("has no pool for a token Coingecko lists none for", async () => {
    stubCoingecko({ data: [], included: [] });
    expect((await readMainPool(TOKEN, config, NOW)).pool).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { parseDecimal, toDecimalString } from "@/lib/shared/money";
import { sampleAddress, sampleSignature } from "@/tests/support/solana-samples";
import { networkPoolsSchema } from "./endpoints/network-pools";
import { trendingPoolsSchema } from "./endpoints/trending-pools";
import { poolOhlcvSchema } from "./endpoints/pool-ohlcv";
import { poolListSchema, poolSchema } from "./endpoints/pool";
import { poolTradesSchema } from "@/scripts/record/pool-trades";
import { searchPoolsSchema } from "./endpoints/search-pools";
import { tokenPriceSchema } from "./endpoints/token-price";
import { tokenPoolsSchema } from "./endpoints/token-pools";
import { walletTradesSchema } from "./endpoints/wallet-trades";

// Shapes below are the examples in https://docs.coingecko.com/reference/, trimmed to the fields we read.
const tokenA = {
  id: "eth_0xa0b8",
  type: "token",
  attributes: {
    address: "0xa0b8",
    name: "USD Coin",
    symbol: "USDC",
    decimals: 6,
    image_url: "https://x.test/a.png",
    coingecko_coin_id: "usd-coin",
  },
};
const tokenB = {
  id: "eth_0xdac1",
  type: "token",
  attributes: {
    address: "0xdac1",
    name: "Tether USD",
    symbol: "USDT",
    decimals: 6,
    image_url: null,
    coingecko_coin_id: null,
  },
};
const dex = { id: "uniswap-v4-ethereum", type: "dex", attributes: { name: "Uniswap V4 (Ethereum)" } };
const poolItem = {
  id: "eth_0x395f",
  type: "pool",
  attributes: {
    base_token_price_usd: "1.0008763651",
    quote_token_price_usd: "0.998449563724543",
    address: "0x395f",
    name: "USDC / USDT",
    pool_created_at: "2025-04-13T14:45:47Z",
    volume_usd: { m5: "100.4", h24: "65665560.4792908" },
    reserve_in_usd: "545933958.0815",
  },
  relationships: {
    base_token: { data: { id: "eth_0xa0b8", type: "token" } },
    quote_token: { data: { id: "eth_0xdac1", type: "token" } },
    dex: { data: { id: "uniswap-v4-ethereum", type: "dex" } },
  },
};

describe("pool schemas", () => {
  it("resolves tokens and dex from included for every pool endpoint", () => {
    const body = { data: [poolItem], included: [tokenA, tokenB, dex] };
    for (const schema of [searchPoolsSchema, networkPoolsSchema, tokenPoolsSchema, trendingPoolsSchema]) {
      const [pool] = schema.parse(body);
      expect(pool).toMatchObject({
        address: "0x395f",
        reserveInUsd: "545933958.0815",
        volumeH24Usd: "65665560.4792908",
        dex: { id: "uniswap-v4-ethereum", name: "Uniswap V4 (Ethereum)" },
        baseToken: { symbol: "USDC", decimals: 6 },
        quoteToken: { symbol: "USDT" },
      });
    }
    expect(poolSchema.parse({ data: poolItem, included: [tokenA, tokenB, dex] }).name).toBe("USDC / USDT");
  });

  it("keeps a pool whose token has no name or symbol, with the address as fallback", () => {
    const nameless = { ...tokenB, attributes: { ...tokenB.attributes, name: null, symbol: null } };
    const [pool] = poolListSchema.parse({ data: [poolItem, poolItem], included: [tokenA, nameless, dex] });
    expect(pool?.quoteToken).toMatchObject({ address: "0xdac1", symbol: "0xdac1", name: "0xdac1" });
    expect(pool?.baseToken.symbol).toBe("USDC");
  });

  it.each([
    ["$WIF", "WIF"],
    ["$wif", "wif"],
    ["WIF", "WIF"],
    ["", ""],
  ])("shows the symbol %j as %j, without the leading $", (symbol, shown) => {
    const dollar = { ...tokenA, attributes: { ...tokenA.attributes, symbol } };
    const [pool] = poolListSchema.parse({ data: [poolItem], included: [dollar, tokenB, dex] });
    expect(pool?.baseToken.symbol).toBe(shown);
  });

  it.each([
    ["an https link", "https://x.test/a.png?1704266489", "https://x.test/a.png?1704266489"],
    ["no image", null, undefined],
    [
      "the placeholder Coingecko sends for a token with no image",
      "https://assets.geckoterminal.com/missing.png",
      undefined,
    ],
    ["a link that is not https", "http://x.test/a.png", undefined],
    ["a link that is not a link", "javascript:alert(1)", undefined],
  ])("keeps the logo of a token for %s", (_name, image, expected) => {
    const token = { ...tokenA, attributes: { ...tokenA.attributes, image_url: image } };
    const [pool] = poolListSchema.parse({ data: [poolItem], included: [token, tokenB, dex] });
    expect(pool?.baseToken.imageUrl).toBe(expected);
  });

  it("reads the 24 hour price change as text, and has none when Coingecko sends none", () => {
    const body = { data: [poolItem], included: [tokenA, tokenB, dex] };
    expect(poolListSchema.parse(body)[0]?.priceChangeH24Percent).toBeNull();
    const changed = {
      ...poolItem,
      attributes: { ...poolItem.attributes, price_change_percentage: { m5: "0", h24: "-4.25" } },
    };
    expect(poolListSchema.parse({ ...body, data: [changed] })[0]?.priceChangeH24Percent).toBe("-4.25");
  });

  it("rejects a pool whose token is missing from included", () => {
    expect(() => poolSchema.parse({ data: poolItem, included: [tokenA] })).toThrowError(/eth_0xdac1/);
  });

  it("rejects a liquidity value that is not a decimal", () => {
    const bad = { ...poolItem, attributes: { ...poolItem.attributes, reserve_in_usd: "lots" } };
    expect(() => poolSchema.parse({ data: bad, included: [tokenA, tokenB] })).toThrow();
  });
});

describe("pool ohlcv schema", () => {
  it("returns candles oldest first with exact decimal text", () => {
    const body = {
      data: {
        id: "c2728da2",
        type: "ohlcv_request_response",
        attributes: {
          ohlcv_list: [
            [1779926400, 1.00208165944741, 1.00257871811779, 0.985925654401274, 1.00027690571219, 3481.679733097695],
            [1779840000, 0.996152188066521, 1.0040610548489, 0.996152188066521, 1.00208165944741, 11911.669491500581],
          ],
        },
      },
      meta: { base: { name: "Tether USD", symbol: "USDT", coingecko_coin_id: "tether", address: "0xdac1" } },
    };
    const { candles } = poolOhlcvSchema.parse(body);
    expect(candles.map((c) => c.time)).toEqual([1779840000, 1779926400]);
    expect(candles[1]?.close).toBe("1.00027690571219");
  });
});

describe("ohlcv numbers", () => {
  it("turns a tiny price in the 1e-7 form into text that parseDecimal reads exactly", () => {
    const body = {
      data: { attributes: { ohlcv_list: [[1779926400, 1e-7, 2.5e-7, 1e-7, 1.2e-7, 4200]] } },
    };
    const [candle] = poolOhlcvSchema.parse(body).candles;
    expect(candle?.open).toBe("1e-7");
    expect(candle?.close).toBe("1.2e-7");
    expect(toDecimalString(parseDecimal(candle?.close ?? ""))).toBe("0.00000012");
  });
});

describe("trades schemas", () => {
  const poolTrade = {
    id: "eth_25191329_0x90a7_99_1779941075",
    type: "trade",
    attributes: {
      block_number: 25191329,
      tx_hash: "0x90a7",
      tx_from_address: "0x0b0d",
      from_token_amount: "0.106968578509495",
      to_token_amount: "211.331589",
      price_from_in_currency_token: "1.0",
      price_to_in_currency_token: "0.000506164643987487",
      price_from_in_usd: "1976.18881048696",
      price_to_in_usd: "1.00027690571219",
      block_timestamp: "2026-05-28T04:04:11Z",
      kind: "buy",
      volume_in_usd: "211.39010792416",
      from_token_address: "0xc02a",
      to_token_address: "0xdac1",
      is_anomalous: false,
    },
  };

  it("parses pool trades and the cursor", () => {
    const page = poolTradesSchema.parse({ data: [poolTrade], meta: { next_cursor: "abc" } });
    expect(page.nextCursor).toBe("abc");
    expect(page.trades[0]).toMatchObject({ txHash: "0x90a7", kind: "buy", toTokenAmount: "211.331589" });
  });

  // The documented example of https://docs.coingecko.com/reference/wallet-trades, all fields kept. It is an Ethereum
  // trade, and this app reads Solana: the transaction hash and the addresses are swapped for Solana ones.
  const documentedWalletTrade = {
    id: "eth_26014653_0x62cea982714040d1e3ccbbb7b34f2038b21ad8f0807f38ab5b649937328f2e21_70_1789858264",
    type: "trade",
    attributes: {
      pool_address: sampleAddress(11),
      pool_dex: "uniswap_v2",
      block_number: 26014653,
      block_timestamp: "2026-09-19T22:50:59Z",
      tx_hash: sampleSignature(12),
      tx_from_address: sampleAddress(13),
      kind: "sell",
      from_token_address: sampleAddress(14),
      to_token_address: sampleAddress(15),
      from_token_amount: "103506.532814702",
      to_token_amount: "0.00501453238225022",
      price_from_in_usd: "0.000127363990398952",
      price_to_in_usd: "2628.96",
      price_from_in_currency_token: "0.0000000484465303385948",
      price_to_in_currency_token: "1.0",
      volume_in_usd: "13.1830050516405",
      is_anomalous: false,
    },
  };

  it("parses the documented wallet trades response, its last page and the unix time", () => {
    const page = walletTradesSchema.parse({ data: [documentedWalletTrade], meta: { next_cursor: null } });
    expect(page.nextCursor).toBeNull();
    expect(walletTradesSchema.parse({ data: [], meta: { next_cursor: "abc" } }).nextCursor).toBe("abc");
    expect(page.trades[0]).toEqual({
      id: documentedWalletTrade.id,
      txHash: sampleSignature(12),
      poolAddress: sampleAddress(11),
      poolDex: "uniswap_v2",
      blockNumber: 26014653,
      blockTimestamp: "2026-09-19T22:50:59Z",
      timestamp: 1789858259,
      txFromAddress: sampleAddress(13),
      kind: "sell",
      fromTokenAddress: sampleAddress(14),
      toTokenAddress: sampleAddress(15),
      fromTokenAmount: "103506.532814702",
      toTokenAmount: "0.00501453238225022",
      priceFromInUsd: "0.000127363990398952",
      priceToInUsd: "2628.96",
      volumeInUsd: "13.1830050516405",
      isAnomalous: false,
    });
  });

  it("rejects a transaction hash that is not a base58 signature", () => {
    const evm = {
      ...documentedWalletTrade,
      attributes: { ...documentedWalletTrade.attributes, tx_hash: "../../x" },
    };
    expect(() => walletTradesSchema.parse({ data: [evm], meta: { next_cursor: null } })).toThrow();
  });

  it("rejects a wallet trade without an amount", () => {
    const { from_token_amount: _drop, ...rest } = documentedWalletTrade.attributes;
    const broken = { id: "x", type: "trade", attributes: rest };
    expect(() => walletTradesSchema.parse({ data: [broken], meta: { next_cursor: null } })).toThrow();
  });
});

describe("token price schema", () => {
  it("returns prices by address and drops unknown tokens", () => {
    const body = {
      data: {
        id: "49dd",
        type: "simple_token_price",
        attributes: {
          token_prices: { "0xc02a": "2084.57379936447", "0xdead": null },
          last_trade_timestamp: { "0xc02a": "1779882383" },
        },
      },
    };
    expect(tokenPriceSchema.parse(body)).toEqual({ "0xc02a": "2084.57379936447" });
  });
});

import { describe, expect, it } from "vitest";
import { networkPoolsSchema } from "./network-pools";
import { tokenOhlcvSchema } from "./token-ohlcv";
import { poolOhlcvSchema } from "./pool-ohlcv";
import { poolSchema } from "./pool";
import { poolTradesSchema } from "./pool-trades";
import { searchPoolsSchema } from "./search-pools";
import { tokenPriceSchema } from "./token-price";
import { tokenPoolsSchema } from "./token-pools";
import { walletTradesSchema } from "./wallet-trades";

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
    for (const schema of [searchPoolsSchema, networkPoolsSchema, tokenPoolsSchema]) {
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
    for (const schema of [poolOhlcvSchema, tokenOhlcvSchema]) {
      const { candles } = schema.parse(body);
      expect(candles.map((c) => c.time)).toEqual([1779840000, 1779926400]);
      expect(candles[1]?.close).toBe("1.00027690571219");
    }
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

  it("parses wallet trades and adds the unix time", () => {
    const walletTrade = {
      id: poolTrade.id,
      type: "trade",
      attributes: { ...poolTrade.attributes, pool_address: "0x86ce", pool_dex: "uniswap_v2" },
    };
    const page = walletTradesSchema.parse({ data: [walletTrade], meta: { next_cursor: null } });
    expect(page.nextCursor).toBeNull();
    expect(page.trades[0]).toMatchObject({ poolAddress: "0x86ce", poolDex: "uniswap_v2", timestamp: 1779941051 });
  });

  it("rejects a wallet trade without an amount", () => {
    const { from_token_amount: _drop, ...rest } = poolTrade.attributes;
    const broken = { id: "x", type: "trade", attributes: { ...rest, pool_address: "p", pool_dex: "d" } };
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

import { describe, expect, it } from "vitest";
import { minuteWindowAround } from "./ohlcv";
import { poolOhlcvRequest } from "./pool-ohlcv";
import { fixtureName, requestKey } from "./request";
import { tokenPriceRequest } from "./token-price";

describe("fixtureName", () => {
  it("does not depend on the order of query params", () => {
    const a = { path: "/onchain/search/pools", query: { query: "bonk", network: "solana", page: 1 } };
    const b = { path: "/onchain/search/pools", query: { page: 1, network: "solana", query: "bonk" } };
    expect(fixtureName(a)).toBe(fixtureName(b));
    expect(requestKey(a)).toBe("/onchain/search/pools?network=solana&page=1&query=bonk");
  });

  it("ignores params that are not set and tells different queries apart", () => {
    const base = { path: "/p", query: { a: "1" } };
    expect(fixtureName({ ...base, query: { a: "1", b: undefined } })).toBe(fixtureName(base));
    expect(fixtureName({ ...base, query: { a: "2" } })).not.toBe(fixtureName(base));
  });

  it("stays a short file name for a request with 100 token addresses", () => {
    const addresses = Array.from({ length: 100 }, (_, i) => `Addr${String(i).padStart(40, "0")}`);
    const name = fixtureName(tokenPriceRequest("solana", addresses));
    expect(name.length).toBeLessThan(150);
    expect(name).toMatch(/^[A-Za-z0-9_.-]+\.json$/);
  });
});

describe("request builders", () => {
  it("sends the same canonical request when defaults are spelled out", () => {
    const short = poolOhlcvRequest("solana", { poolAddress: "P", timeframe: "minute" });
    const full = poolOhlcvRequest("solana", { poolAddress: "P", timeframe: "minute", aggregate: 1, token: "base" });
    expect(fixtureName(short)).toBe(fixtureName(full));
  });

  it("uses one token price request for the same set of addresses in any order", () => {
    expect(fixtureName(tokenPriceRequest("solana", ["b", "a", "b"]))).toBe(
      fixtureName(tokenPriceRequest("solana", ["a", "b"])),
    );
  });

  it("covers the gap on both sides of the swap minute", () => {
    // 2026-12-08T07:10:42Z, gap 15: candles 06:55 .. 07:25, 31 of them.
    const swap = Date.UTC(2026, 11, 8, 7, 10, 42) / 1000;
    const { beforeTimestamp, limit } = minuteWindowAround(swap, 15);
    expect(limit).toBe(31);
    expect(beforeTimestamp).toBe(Date.UTC(2026, 11, 8, 7, 25, 0) / 1000);
    expect(beforeTimestamp - (limit - 1) * 60).toBe(Date.UTC(2026, 11, 8, 6, 55, 0) / 1000);
  });
});

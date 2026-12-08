import { describe, expect, it } from "vitest";
import { minuteWindowAround } from "./ohlcv";
import { poolOhlcvRequest } from "./pool-ohlcv";
import { fixtureName, requestKey } from "./request";
import { sampleAddress } from "@/lib/test/solana-samples";
import { CoingeckoError } from "./errors";
import { poolRequest } from "./pool-details";
import { tokenPriceRequest, tokenPriceRequests } from "./token-price";
import { walletTradesRequest } from "./wallet-trades";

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
    const addresses = Array.from({ length: 100 }, (_, i) => sampleAddress(i));
    const name = fixtureName(tokenPriceRequest("solana", addresses));
    expect(name.length).toBeLessThan(150);
    expect(name).toMatch(/^[A-Za-z0-9_.-]+\.json$/);
  });
});

describe("request builders", () => {
  it("sends the same canonical request when defaults are spelled out", () => {
    const poolAddress = sampleAddress(1);
    const short = poolOhlcvRequest("solana", { poolAddress, timeframe: "minute" });
    const full = poolOhlcvRequest("solana", { poolAddress, timeframe: "minute", aggregate: 1, token: "base" });
    expect(fixtureName(short)).toBe(fixtureName(full));
  });

  it("uses one token price request for the same set of addresses in any order", () => {
    const [a, b] = [sampleAddress(1), sampleAddress(2)] as const;
    expect(fixtureName(tokenPriceRequest("solana", [b, a, b]))).toBe(fixtureName(tokenPriceRequest("solana", [a, b])));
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

describe("address validation", () => {
  const hostile = ["../x", "a/b", "a?b=c", "a#b", "a%2Fb", "", "short", `${sampleAddress(1)}/trades`];

  it.each(hostile)("refuses %j as an address in every path builder", (bad) => {
    const builders = [
      () => walletTradesRequest("solana", { address: bad }),
      () => poolRequest("solana", bad),
      () => poolOhlcvRequest("solana", { poolAddress: bad, timeframe: "minute" }),
      () => tokenPriceRequest("solana", [bad]),
    ];
    for (const build of builders) expect(build).toThrowError(CoingeckoError);
  });

  it("does not echo the refused value in the error", () => {
    expect(() => poolRequest("solana", "../secret")).not.toThrowError(/secret/);
  });

  it("encodes the network segment", () => {
    expect(poolRequest("so/lana", sampleAddress(1)).path).toBe(`/onchain/networks/so%2Flana/pools/${sampleAddress(1)}`);
  });
});

describe("token price chunks", () => {
  const many = Array.from({ length: 101 }, (_, i) => sampleAddress(i));

  it("refuses more than 100 addresses in one call", () => {
    expect(() => tokenPriceRequest("solana", many)).toThrowError(CoingeckoError);
  });

  it("splits any number of addresses into calls of at most 100", () => {
    const calls = tokenPriceRequests("solana", many);
    expect(calls).toHaveLength(2);
    const counts = calls.map((call) => call.path.split("/token_price/")[1]?.split(",").length);
    expect(counts).toEqual([100, 1]);
  });
});

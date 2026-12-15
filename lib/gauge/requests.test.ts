import { expect, it } from "vitest";
import { requestKey } from "@/lib/coingecko/request";
import { gaugeCandlesRequest } from "./requests";
import { at } from "@/tests/support/gauge-helpers";

// A recorded fixture is found by its request: one item must always be the same request, whatever second it is read.
it("names one request for every second of the publication minute, and another for the next minute", () => {
  const pool = {
    poolAddress: "11111111111111111111111111111111",
    tokenAddress: "So11111111111111111111111111111111111111112",
  };
  const params = { horizonMinutes: 60, maxGapMinutes: 15 };
  const key = (publishedAt: number) => requestKey(gaugeCandlesRequest("solana", pool, publishedAt, params));
  expect(key(at(5) + 59)).toBe(key(at(5)));
  expect(key(at(6))).not.toBe(key(at(5)));
});

import { describe, expect, it } from "vitest";
import { requestKey } from "@/lib/coingecko/request";
import { gaugeCandlesRequest } from "./requests";
import { at } from "./test-helpers";

const pool = {
  poolAddress: "11111111111111111111111111111111",
  tokenAddress: "So11111111111111111111111111111111111111112",
};
const params = { horizonMinutes: 60, maxGapMinutes: 15 };

describe("gaugeCandlesRequest", () => {
  it("is one request for every second of a minute, so a recorded fixture is found", () => {
    const first = gaugeCandlesRequest("solana", pool, at(5), params);
    expect(requestKey(gaugeCandlesRequest("solana", pool, at(5) + 59, params))).toBe(requestKey(first));
    expect(requestKey(gaugeCandlesRequest("solana", pool, at(6), params))).not.toBe(requestKey(first));
  });

  it("reaches the horizon plus the gap after the publication minute, whatever the age", () => {
    const request = gaugeCandlesRequest("solana", pool, at(5) + 30, params);
    expect(request.query).toMatchObject({
      token: pool.tokenAddress,
      before_timestamp: at(5 + 75),
      limit: 77,
    });
  });
});

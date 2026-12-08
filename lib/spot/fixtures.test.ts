import { describe, expect, it } from "vitest";
import { readFixture } from "@/lib/coingecko/fixtures";
import { ohlcvSchema } from "@/lib/coingecko/ohlcv";
import { poolOhlcvRequest } from "@/lib/coingecko/pool-ohlcv";
import { searchPoolsRequest, searchPoolsSchema } from "@/lib/coingecko/search-pools";
import { tokenPoolsRequest, tokenPoolsSchema } from "@/lib/coingecko/token-pools";
import { parseResponse } from "@/lib/coingecko/client";
import { readEnvExample } from "@/lib/test/env-example";
import { candlesResponseSchema, poolsResponseSchema } from "./api";
import { SPOT_INTERVALS } from "./intervals";

const { COINGECKO_NETWORK: NETWORK = "", DEFAULT_TOKEN_MINT: DEFAULT_TOKEN = "" } = readEnvExample();

/** The demo reads these through the same request builders the routes use, so a file named wrongly fails here. */
describe("committed spot fixtures", () => {
  it("answer the search, the pools and every interval, and survive the route JSON", async () => {
    const searchRequest = searchPoolsRequest(NETWORK, { query: "JUP" });
    const search = parseResponse(searchRequest, searchPoolsSchema, await readFixture(searchRequest));
    expect(poolsResponseSchema.parse(JSON.parse(JSON.stringify(search)))).toHaveLength(search.length);

    const poolsRequest = tokenPoolsRequest(NETWORK, { tokenAddress: DEFAULT_TOKEN });
    const pools = parseResponse(poolsRequest, tokenPoolsSchema, await readFixture(poolsRequest));
    expect(pools.length).toBeGreaterThan(0);
    expect(poolsResponseSchema.parse(JSON.parse(JSON.stringify(pools)))).toHaveLength(pools.length);

    const [top] = pools;
    for (const { timeframe } of SPOT_INTERVALS) {
      const request = poolOhlcvRequest(NETWORK, { poolAddress: top?.address ?? "", timeframe });
      const { candles } = parseResponse(request, ohlcvSchema, await readFixture(request));
      expect(candles.length).toBeGreaterThan(0);
      expect(candlesResponseSchema.parse(JSON.parse(JSON.stringify(candles)))).toEqual(candles);
    }
  });
});

import { describe, expect, it } from "vitest";
import { parseResponse } from "@/lib/coingecko/client";
import { readFixture } from "@/lib/coingecko/recording/fixtures";
import { readManifest } from "@/lib/coingecko/recording/manifest";
import { OHLCV_TIMEFRAMES, ohlcvSchema } from "@/lib/coingecko/endpoints/ohlcv";
import { poolOhlcvRequest } from "@/lib/coingecko/endpoints/pool-ohlcv";
import { searchPoolsRequest, searchPoolsSchema } from "@/lib/coingecko/endpoints/search-pools";
import { tokenPoolsRequest, tokenPoolsSchema } from "@/lib/coingecko/endpoints/token-pools";
import { readEnvExample } from "@/tests/support/env-example";
import { candleListSchema, poolListSchema } from "./api";
import { tokenSide } from "./pools/pools";

const { DEFAULT_TOKEN_MINT: DEFAULT_TOKEN = "" } = readEnvExample();

/** The demo reads these through the same request builders the routes use, so a file named wrongly fails here. */
describe("committed spot fixtures", () => {
  it("name their source in the manifest", async () => {
    const manifest = await readManifest();
    expect(["coingecko-pro", "geckoterminal-public"]).toContain(manifest.sources.spot);
    expect(manifest.tokens[0]).toMatchObject({ address: DEFAULT_TOKEN });
  });

  it("answer the default token's search, its pools and every interval, and survive the route JSON", async () => {
    const { network, tokens } = await readManifest();
    const token = tokens.find((entry) => entry.address === DEFAULT_TOKEN);
    expect(token).toBeDefined();

    const searchRequest = searchPoolsRequest(network, { query: token?.symbol ?? "" });
    const search = parseResponse(searchRequest, searchPoolsSchema, await readFixture(searchRequest));
    expect(poolListSchema.parse(JSON.parse(JSON.stringify(search)))).toHaveLength(search.length);

    const poolsRequest = tokenPoolsRequest(network, { tokenAddress: DEFAULT_TOKEN });
    const pools = parseResponse(poolsRequest, tokenPoolsSchema, await readFixture(poolsRequest));
    expect(poolListSchema.parse(JSON.parse(JSON.stringify(pools)))).toHaveLength(pools.length);

    const [top] = pools;
    expect(top).toBeDefined();
    for (const timeframe of OHLCV_TIMEFRAMES) {
      const side = top ? tokenSide(top, DEFAULT_TOKEN) : "base";
      const request = poolOhlcvRequest(network, { poolAddress: top?.address ?? "", timeframe, token: side });
      const { candles } = parseResponse(request, ohlcvSchema, await readFixture(request));
      expect(candles.length).toBeGreaterThan(0);
      expect(candleListSchema.parse(JSON.parse(JSON.stringify(candles)))).toEqual(candles);
    }
  });
});

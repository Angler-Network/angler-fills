import { describe, expect, it } from "vitest";
import { AnglerError } from "@/lib/angler/errors";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { SiteLimitError } from "@/lib/coingecko/site-limit";
import { toBacktestFailure } from "./backtest-failure";

// Cloudflare replaces an origin 502 or 504 with its own page and drops our JSON: an upstream failure answers 503.
describe("toBacktestFailure", () => {
  it.each([
    ["Coingecko has no such token", new CoingeckoError("http", "/x", "not found", 404), 404, "no_pool"],
    ["Coingecko answers 500", new CoingeckoError("http", "/x", "boom", 500), 503, "upstream_failed"],
    ["Coingecko times out", new CoingeckoError("timeout", "/x", "slow"), 503, "upstream_failed"],
    ["Angler cannot be reached", new AnglerError("network", "/v1/news", "down"), 503, "upstream_failed"],
    ["Coingecko rate limits", new CoingeckoError("rate_limit", "/x", "slow down", 429), 429, "rate_limited"],
    ["the app itself fails", new Error("bug"), 500, "internal_error"],
  ])("answers %s with %i and the code %s", (_name, error, status, code) => {
    expect(toBacktestFailure(error)).toMatchObject({ status, body: { error: code } });
  });

  it.each([
    ["Coingecko times out", new CoingeckoError("timeout", "/x", "slow"), "Coingecko did not answer with usable data."],
    ["Angler times out", new AnglerError("timeout", "/v1/news", "slow"), "Angler did not answer with usable data."],
    ["Angler rate limits", new AnglerError("rate_limit", "/v1/news", "slow down", 429), "Angler is rate limiting"],
  ])("names the provider when %s", (_name, error, text) => {
    expect(toBacktestFailure(error).body.message).toContain(text);
  });

  it("tells a client the site-wide limit is used up when to come back, and a provider's own 429 nothing it does not know", () => {
    expect(toBacktestFailure(new SiteLimitError("/x", 17))).toMatchObject({
      status: 429,
      body: { error: "rate_limited" },
      headers: { "retry-after": "17" },
    });
    expect(toBacktestFailure(new CoingeckoError("rate_limit", "/x", "slow down", 429)).headers).toEqual({});
  });
});

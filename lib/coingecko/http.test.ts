import { describe, expect, it } from "vitest";
import { CoingeckoError, type CoingeckoErrorKind } from "./errors";
import { z } from "zod";
import { errorResponse, NOT_FOUND } from "./http";

const SECRET_DETAIL = "pro-api key=abc123 /onchain/secret-path";

async function answer(error: unknown): Promise<{ status: number; code: string; message: string }> {
  const response = errorResponse(error);
  const body = (await response.json()) as { error: string; message: string };
  return { status: response.status, code: body.error, message: body.message };
}

// Cloudflare replaces an origin 502 or 504 with its own page and drops our JSON: no failure may answer with them.
describe("errorResponse", () => {
  it.each<[CoingeckoErrorKind, number | undefined, number, string, string]>([
    ["http", 404, 404, "no_pool", "No pool found for this token."],
    ["fixture", undefined, 404, "no_demo_data", "Demo mode has no recording for this request."],
    ["rate_limit", 429, 429, "rate_limited", "Market data is busy. Try again in a moment."],
    ["input", undefined, 400, "invalid_query", "The request is not valid."],
    [
      "timeout",
      undefined,
      503,
      "upstream_failed",
      "The market data service took too long to answer. Try again in a moment.",
    ],
    ["http", 500, 503, "upstream_failed", "The market data service did not answer. Try again in a moment."],
    ["http", 502, 503, "upstream_failed", "The market data service did not answer. Try again in a moment."],
    ["network", undefined, 503, "upstream_failed", "The market data service did not answer. Try again in a moment."],
    ["schema", undefined, 503, "upstream_failed", "The market data service did not answer. Try again in a moment."],
    // A broken deploy or a bug is not the service being down: no "try again".
    ["config", undefined, 500, "internal_error", "An internal error stopped this request."],
  ])(
    "answers a %s failure (upstream %s) with %i, the code %s and a fixed text",
    async (kind, upstream, status, code, text) => {
      const result = await answer(new CoingeckoError(kind, "/onchain/secret-path", SECRET_DETAIL, upstream));
      expect(result).toEqual({ status, code, message: text });
      expect(result.message).not.toMatch(/abc123|secret-path|key=/i);
    },
  );

  it.each([
    ["an Error", new Error(SECRET_DETAIL)],
    ["a TypeError", new TypeError(SECRET_DETAIL)],
    ["a ZodError", new z.ZodError([])],
  ])("answers %s with 500 and a fixed text, never with try again", async (_name, error) => {
    expect(await answer(error)).toEqual({
      status: 500,
      code: "internal_error",
      message: "An internal error stopped this request.",
    });
  });

  it("names what was not found by the code and text of the route", async () => {
    const notFound = new CoingeckoError("http", "/x", "not found", 404);
    const body = async (name: keyof typeof NOT_FOUND) => answer404(notFound, NOT_FOUND[name]);
    expect(await body("candles")).toEqual({ code: "no_candles", message: "No candles for this pool." });
    expect(await body("price")).toEqual({ code: "no_price", message: "No price for this token." });
    expect(await body("poolData")).toEqual({ code: "no_pool_data", message: "No pool data for this pool." });
    expect(await answer404(notFound)).toEqual({ code: "no_pool", message: "No pool found for this token." });
  });
});

async function answer404(error: unknown, notFound?: (typeof NOT_FOUND)[keyof typeof NOT_FOUND]) {
  const body = (await errorResponse(error, notFound).json()) as { error: string; message: string };
  return { code: body.error, message: body.message };
}

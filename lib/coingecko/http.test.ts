import { describe, expect, it } from "vitest";
import { CoingeckoError, type CoingeckoErrorKind } from "./errors";
import { z } from "zod";
import { errorResponse, NOT_FOUND_TEXT } from "./http";

const SECRET_DETAIL = "pro-api key=abc123 /onchain/secret-path";

async function answer(error: unknown): Promise<{ status: number; error: string }> {
  const response = errorResponse(error);
  return { status: response.status, error: ((await response.json()) as { error: string }).error };
}

// Cloudflare replaces an origin 502 or 504 with its own page and drops our JSON: no failure may answer with them.
describe("errorResponse", () => {
  it.each<[CoingeckoErrorKind, number | undefined, number, string]>([
    ["http", 404, 404, "No pool found for this token."],
    ["fixture", undefined, 404, "Demo mode has no recording for this request."],
    ["rate_limit", 429, 429, "Market data is busy. Try again in a moment."],
    ["input", undefined, 400, "Invalid request."],
    ["timeout", undefined, 503, "The market data service took too long to answer. Try again in a moment."],
    ["http", 500, 503, "The market data service did not answer. Try again in a moment."],
    ["http", 502, 503, "The market data service did not answer. Try again in a moment."],
    ["network", undefined, 503, "The market data service did not answer. Try again in a moment."],
    ["schema", undefined, 503, "The market data service did not answer. Try again in a moment."],
    // A broken deploy or a bug is not the service being down: no "try again".
    ["config", undefined, 500, "An internal error stopped this request."],
  ])("answers a %s failure (upstream %s) with %i and a fixed text", async (kind, upstream, status, text) => {
    const result = await answer(new CoingeckoError(kind, "/onchain/secret-path", SECRET_DETAIL, upstream));
    expect(result).toEqual({ status, error: text });
    expect(result.error).not.toMatch(/abc123|secret-path|key=/i);
  });

  it.each([
    ["an Error", new Error(SECRET_DETAIL)],
    ["a TypeError", new TypeError(SECRET_DETAIL)],
    ["a ZodError", new z.ZodError([])],
  ])("answers %s with 500 and a fixed text, never with try again", async (_name, error) => {
    expect(await answer(error)).toEqual({ status: 500, error: "An internal error stopped this request." });
  });

  it("names what was not found by the text of the route", async () => {
    const notFound = new CoingeckoError("http", "/x", "not found", 404);
    const text = async (name: keyof typeof NOT_FOUND_TEXT) =>
      ((await errorResponse(notFound, NOT_FOUND_TEXT[name]).json()) as { error: string }).error;
    expect(await text("candles")).toBe("No candles for this pool.");
    expect(await text("price")).toBe("No price for this token.");
    expect(await text("poolData")).toBe("No pool data for this pool.");
    expect(((await errorResponse(notFound).json()) as { error: string }).error).toBe("No pool found for this token.");
  });
});

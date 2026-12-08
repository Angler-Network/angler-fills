import { describe, expect, it } from "vitest";
import { CoingeckoError, type CoingeckoErrorKind } from "./errors";
import { errorResponse } from "./http";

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
    ["config", undefined, 503, "The market data service did not answer. Try again in a moment."],
  ])("answers a %s failure (upstream %s) with %i and a fixed text", async (kind, upstream, status, text) => {
    const result = await answer(new CoingeckoError(kind, "/onchain/secret-path", SECRET_DETAIL, upstream));
    expect(result).toEqual({ status, error: text });
    expect(result.error).not.toMatch(/abc123|secret-path|key=/i);
  });

  it("treats any other error as the service not answering", async () => {
    expect(await answer(new Error(SECRET_DETAIL))).toEqual({
      status: 503,
      error: "The market data service did not answer. Try again in a moment.",
    });
  });
});

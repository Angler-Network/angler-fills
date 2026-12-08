import { describe, expect, it } from "vitest";
import { CoingeckoError, type CoingeckoErrorKind } from "./errors";
import { errorResponse } from "./http";

const SECRET_DETAIL = "pro-api key=abc123 /onchain/secret-path";

async function answer(error: unknown): Promise<{ status: number; error: string }> {
  const response = errorResponse(error);
  return { status: response.status, error: ((await response.json()) as { error: string }).error };
}

describe("errorResponse", () => {
  it.each<[CoingeckoErrorKind, number]>([
    ["rate_limit", 429],
    ["timeout", 504],
    ["fixture", 404],
    ["input", 400],
    ["http", 502],
    ["schema", 502],
    ["network", 502],
    ["config", 502],
  ])("answers a %s failure with %i and a fixed text", async (kind, status) => {
    const result = await answer(new CoingeckoError(kind, "/onchain/secret-path", SECRET_DETAIL, 500));
    expect(result.status).toBe(status);
    expect(result.error).not.toMatch(/abc123|secret-path|key/i);
  });

  it("treats any other error as unavailable", async () => {
    expect(await answer(new Error(SECRET_DETAIL))).toEqual({
      status: 502,
      error: "Market data is unavailable right now.",
    });
  });
});

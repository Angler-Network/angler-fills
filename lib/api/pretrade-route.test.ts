import { afterEach, describe, expect, it, vi } from "vitest";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { REPORT_SOL, REPORT_USDC } from "@/tests/support/report-env";
import { poolQuerySchema, pricesQuerySchema } from "../pretrade/api";
import { pretradeResponse } from "./pretrade-route";

const url = (query: string) => new Request(`http://localhost/api/pretrade/prices?${query}`);
const valid = `inputMint=${REPORT_SOL}&outputMint=${REPORT_USDC}`;

afterEach(() => vi.restoreAllMocks());

describe("pretradeResponse", () => {
  it.each([
    ["inputMint", `inputMint=not-an-address&outputMint=${REPORT_USDC}`],
    ["inputMint, a path", `inputMint=../../x&outputMint=${REPORT_USDC}`],
    ["outputMint", `inputMint=${REPORT_SOL}&outputMint=not-an-address`],
    ["a missing outputMint", `inputMint=${REPORT_SOL}`],
  ])("answers 400 for a bad %s on the prices route", async (_name, query) => {
    const read = vi.fn();
    expect((await pretradeResponse(url(query), pricesQuerySchema, read)).status).toBe(400);
    expect(read).not.toHaveBeenCalled();
  });

  it.each(["token=not-an-address", "token=", ""])("answers 400 for the pool query %j", async (query) => {
    const read = vi.fn();
    expect((await pretradeResponse(url(query), poolQuerySchema, read)).status).toBe(400);
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a token Coingecko does not know",
      new CoingeckoError("http", "/x/SECRET-PATH", "not found", 404),
      404,
      { error: "no_pool", message: "No pool found for this token." },
    ],
    [
      "a missing fixture",
      new CoingeckoError("fixture", "/x", "no recorded fixture for SECRET-PATH"),
      404,
      { error: "no_demo_data", message: "Demo mode has no recording for this request." },
    ],
    [
      "a Coingecko failure",
      new CoingeckoError("http", "/x/SECRET-PATH", "boom", 500),
      503,
      { error: "upstream_failed", message: "The market data service did not answer. Try again in a moment." },
    ],
  ])("answers %s with a status Cloudflare passes through and a fixed text", async (_name, error, status, body) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await pretradeResponse(url(valid), pricesQuerySchema, () => Promise.reject(error));
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual(body);
  });

  it("tells a rate limit from another failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const limited = () => Promise.reject(new CoingeckoError("rate_limit", "/x", "slow down", 429));
    const response = await pretradeResponse(url(valid), pricesQuerySchema, limited);
    expect(await response.json()).toEqual({
      error: "rate_limited",
      message: "Market data is busy. Try again in a moment.",
    });
  });
});

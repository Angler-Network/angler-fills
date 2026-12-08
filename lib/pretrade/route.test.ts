import { afterEach, describe, expect, it, vi } from "vitest";
import { CoingeckoError } from "@/lib/coingecko/errors";
import { REPORT_SOL, REPORT_USDC } from "@/lib/test/report-env";
import { poolQuerySchema, pricesQuerySchema } from "./api";
import { pretradeResponse } from "./route";

const url = (query: string) => new Request(`http://localhost/api/pretrade/prices?${query}`);
const valid = `inputMint=${REPORT_SOL}&outputMint=${REPORT_USDC}`;

afterEach(() => vi.restoreAllMocks());

describe("pretradeResponse", () => {
  it("rejects a query that is not two Solana addresses before it reads anything", async () => {
    const read = vi.fn();
    const response = await pretradeResponse(url("inputMint=../../x&outputMint=y"), pricesQuerySchema, read);
    expect(response.status).toBe(400);
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    ["inputMint", `inputMint=not-an-address&outputMint=${REPORT_USDC}`],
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

  it("answers a missing fixture or a Coingecko failure with a fixed text, so the card can show nothing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failing = () => Promise.reject(new CoingeckoError("fixture", "/x", "no recorded fixture for SECRET-PATH"));
    const response = await pretradeResponse(url(valid), pricesQuerySchema, failing);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Market data is unavailable." });
  });

  it("tells a rate limit from another failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const limited = () => Promise.reject(new CoingeckoError("rate_limit", "/x", "slow down", 429));
    const response = await pretradeResponse(url(valid), pricesQuerySchema, limited);
    expect(await response.json()).toEqual({ error: "Market data is busy. Try again in a moment." });
  });
});

import { describe, expect, it } from "vitest";
import { sampleAddress } from "@/tests/support/solana-samples";
import { candlesQuerySchema } from "./api";

describe("candlesQuerySchema", () => {
  const pool = sampleAddress(1);

  it("needs the side of the pool whose price the candles show", () => {
    expect(candlesQuerySchema.safeParse({ pool, timeframe: "hour", token: "quote" }).success).toBe(true);
    expect(candlesQuerySchema.safeParse({ pool, timeframe: "hour" }).success).toBe(false);
    expect(candlesQuerySchema.safeParse({ pool, timeframe: "hour", token: sampleAddress(2) }).success).toBe(false);
  });

  it("refuses a timeframe Coingecko does not have and a pool that is not an address", () => {
    expect(candlesQuerySchema.safeParse({ pool, timeframe: "week", token: "base" }).success).toBe(false);
    expect(candlesQuerySchema.safeParse({ pool: "../x", timeframe: "day", token: "base" }).success).toBe(false);
  });
});

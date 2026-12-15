import { describe, expect, it } from "vitest";
import example from "@/tests/support/jupiter-quote.example.json";
import { quoteSchema, routeLabels } from "./schema";

describe("quoteSchema", () => {
  it("parses a recorded Jupiter quote", () => {
    const quote = quoteSchema.parse(example);
    expect(quote.outAmount).toBe("597240");
    expect(quote.otherAmountThreshold).toBe("594254");
    expect(quote.slippageBps).toBe(50);
    expect(quote.priceImpactPct).toBe("0.0001256353489487357015844199");
    expect(quote.platformFee).toBeNull();
  });

  it("keeps the fields it does not read, because the whole quote goes back to /swap", () => {
    const quote = quoteSchema.parse(example);
    expect(quote).toMatchObject({ contextSlot: example.contextSlot, swapUsdValue: example.swapUsdValue });
    expect(quote.routePlan[0]?.swapInfo).toMatchObject({ ammKey: example.routePlan[0]?.swapInfo.ammKey });
  });

  it("lists the DEX labels of the route", () => {
    expect(routeLabels(quoteSchema.parse(example))).toEqual(["Deriverse"]);
  });

  it("rejects amounts that are not integer base units", () => {
    expect(() => quoteSchema.parse({ ...example, outAmount: "0.5" })).toThrow();
    expect(() => quoteSchema.parse({ ...example, outAmount: 597264 })).toThrow();
  });
});

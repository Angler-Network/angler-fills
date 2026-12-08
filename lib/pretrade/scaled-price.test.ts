import { describe, expect, it } from "vitest";
import { priceForCost } from "./scaled-price";

const NOW = 1_800_000_000;
const TOLERANCE = 20;
const scaledUi = (multiplier: string) => ({
  multiplier,
  newMultiplier: multiplier,
  newMultiplierEffectiveTimestamp: 0,
  readAt: "2026-12-08T16:00:00.000Z",
});
const eight = (rawPriceUsd: string | null) => ({ scaledUi: scaledUi("8"), rawPriceUsd });

// The quote counts raw units, so the cost needs USD per raw token: $700 here, $87.5 per wallet token.
describe("the price a trade's cost multiplies the quote's raw amount by", () => {
  it.each([
    ["an unscaled token, or a mint that could not be read", null, "700", "700", undefined],
    ["a raw price", eight("705"), "700", "700", "converted"],
    ["a wallet price, multiplied back to raw", eight("705"), "87.5", "700", "already_wallet"],
    ["a price near neither unit: no price", eight("2000"), "100", null, "not_decided"],
    ["a scaled token with no quote to compare with: no price", eight(null), "700", null, "not_decided"],
    [
      "a multiplier near 1: Coingecko's price, with the unit not decided",
      { scaledUi: scaledUi("1.0261"), rawPriceUsd: "705" },
      "700",
      "700",
      "ambiguous",
    ],
    ["a multiplier of 1: nothing to say", { scaledUi: scaledUi("1"), rawPriceUsd: null }, "700", "700", undefined],
  ])("%s", (_name, pricing, price, expected, unit) => {
    const result = priceForCost("MINT", price, pricing, TOLERANCE, NOW);
    expect(result.priceUsd === null ? null : Number(result.priceUsd)).toBe(expected === null ? null : Number(expected));
    expect(result.scaledUi?.unit).toBe(unit);
  });

  it("reads nothing for a token Coingecko has no price for", () => {
    expect(priceForCost("MINT", null, eight("705"), TOLERANCE, NOW)).toEqual({ priceUsd: null });
  });
});

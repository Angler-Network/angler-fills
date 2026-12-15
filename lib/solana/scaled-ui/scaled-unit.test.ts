import { describe, expect, it } from "vitest";
import { Money } from "@/lib/shared/money";
import type { ScaledUi } from "./scaled-ui";
import { classifyPriceUnit, decidePriceUnit, tradePriceUnitText, unitGapPercent } from "./scaled-unit";

const NOW = 1_800_000_000;
const TOLERANCE = 20;
const mint = (multiplier: string): ScaledUi => ({
  multiplier,
  newMultiplier: multiplier,
  newMultiplierEffectiveTimestamp: 0,
  readAt: "2026-12-08T16:00:00.000Z",
});

// SNDKx on 8 December: the quote prices a raw token at $697.5, a wallet token at 697.5 / 8.0000006 = $87.18.
describe("the unit of a Coingecko price of a scaled token", () => {
  it.each([
    ["a Raydium pool price near the raw price", "697", "697.5", "8.0000006", "raw"],
    ["the ZeroFi pool price near the wallet price (a few percent stale)", "91", "697.5", "8.0000006", "wallet"],
    ["a price near neither", "300", "697.5", "8.0000006", "not_decided"],
    ["a multiplier of 1.0261: both units are inside the tolerance", "697", "697.5", "1.0261", "ambiguous"],
    ["a price of zero", "0", "697.5", "8", "not_decided"],
    ["a price that is not a number", "n/a", "697.5", "8", "not_decided"],
  ])("%s", (_name, price, anchor, multiplier, expected) => {
    expect(classifyPriceUnit(price, anchor, multiplier, TOLERANCE)).toBe(expected);
  });
});

describe("what is shown for a price", () => {
  const pricing = (rawPriceUsd: string | null) => ({ scaledUi: mint("8.0000006"), rawPriceUsd });

  it("converts a raw price into the wallet's unit and says it did", () => {
    const decided = decidePriceUnit("MINT", "697", pricing("697.5"), TOLERANCE, NOW);
    expect(decided?.scaledUi.unit).toBe("converted");
    // 697 / 8.0000006, exact to the digits shown.
    expect(new Money(decided?.price ?? "0").toDecimalPlaces(8).toString()).toBe("87.12499347");
  });

  it("leaves a wallet price as it is", () => {
    expect(decidePriceUnit("MINT", "91", pricing("697.5"), TOLERANCE, NOW)).toMatchObject({
      price: "91",
      scaledUi: { unit: "already_wallet" },
    });
  });

  it.each([
    ["no quote price to compare with", pricing(null), "697"],
    ["a price near neither unit", pricing("2000"), "697"],
  ])("keeps Coingecko's price and says the unit is not decided: %s", (_name, anchored, price) => {
    expect(decidePriceUnit("MINT", price, anchored, TOLERANCE, NOW)).toMatchObject({
      price,
      scaledUi: { unit: "not_decided" },
    });
  });

  it("shows nothing for a multiplier of 1: wallet and raw amounts are the same", () => {
    expect(decidePriceUnit("MINT", "5", { scaledUi: mint("1"), rawPriceUsd: null }, TOLERANCE, NOW)).toBeNull();
  });
});

describe("how far apart the units are", () => {
  it.each([
    ["1.0261", "2.6"],
    ["0.9", "11.1"],
    ["8.0000006", "700"],
  ])("a multiplier of %s: up to %s%%", (multiplier, expected) => {
    expect(unitGapPercent(multiplier)).toBe(expected);
  });
});

describe("the line under a trade's cost", () => {
  const config = mint("8.0000006");

  it("says a wallet price is multiplied back to the quote's raw unit, and that an undecided one cannot price the cost", () => {
    expect(tradePriceUnitText({ mint: "M", unit: "already_wallet", config }, "SNDKx")).toContain(
      "times the multiplier 8.0000006",
    );
    expect(tradePriceUnitText({ mint: "M", unit: "not_decided", config }, "SNDKx")).toContain("cost cannot be priced");
  });

  it("states the bound of a cost whose unit is not decided because the multiplier is near 1", () => {
    expect(tradePriceUnitText({ mint: "M", unit: "ambiguous", config: mint("1.0261") }, "SNDKx")).toBe(
      "SNDKx: the unit of its price is unclear, so the cost can be off by up to 2.6%.",
    );
  });
});

import { describe, expect, it } from "vitest";
import { Money } from "@/lib/shared/money";
import { amountOfUnits, multiplierAt, multiplierBasis, type ScaledUi, toUiAmount, toUiPrice } from "./scaled-ui";

const EFFECTIVE = 1_800_000_000;

function mint(multiplier: string, newMultiplier: string, effective = EFFECTIVE): ScaledUi {
  return { multiplier, newMultiplier, newMultiplierEffectiveTimestamp: effective, readAt: "2026-12-08T16:00:00Z" };
}

describe("the multiplier in force", () => {
  it.each([
    ["a mint without the extension", null, EFFECTIVE, "1"],
    ["before the effective time: the old multiplier", mint("1", "8"), EFFECTIVE - 1, "1"],
    ["at the effective time: the new multiplier", mint("1", "8"), EFFECTIVE, "8"],
    ["after it", mint("1.0261", "1.0302"), EFFECTIVE + 86_400, "1.0302"],
    [
      "an effective time of zero: the new multiplier always holds",
      mint("8.0000006", "8.0000006", 0),
      1_700_000_000,
      "8.0000006",
    ],
  ])("%s", (_name, scaledUi, at, expected) => {
    expect(multiplierAt(scaledUi, at)).toBe(expected);
  });
});

describe("whether the multiplier is known to have been in force", () => {
  it.each([
    ["an effective time of 0: the mint keeps no history", mint("8", "8", 0), EFFECTIVE + 100, "as_read"],
    ["after the effective time", mint("1", "8"), EFFECTIVE, "in_force"],
    [
      "before the effective time: the old multiplier may not be the one in force then",
      mint("1", "8"),
      EFFECTIVE - 1,
      "as_read",
    ],
  ])("%s", (_name, scaledUi, at, expected) => {
    expect(multiplierBasis(scaledUi, at)).toBe(expected);
  });
});

describe("a price and an amount in the wallet's units", () => {
  // The report's SNDK row: sold 0.015773 raw for 11.192513 USDC, a pool price of 711.29 per raw token.
  it.each([
    ["a split of 8", "0.015773", "711.29", "8", "0.126184"],
    ["a dividend factor of 1.0261", "0.015773", "711.29", "1.0261", "0.016184"],
    ["a multiplier of 1: nothing changes", "0.015773", "711.29", "1", "0.015773"],
  ])("%s: the UI amount is raw x multiplier", (_name, amount, _price, multiplier, shown) => {
    expect(new Money(toUiAmount(amount, multiplier)).toDecimalPlaces(6, Money.ROUND_DOWN).toFixed()).toBe(shown);
  });

  it.each([
    ["a split of 8", "8"],
    ["a dividend factor of 1.0261", "1.0261"],
    ["a multiplier of 8.000000606916512", "8.000000606916512"],
  ])("%s: the USD value of the swap is the same in both units", (_name, multiplier) => {
    const amount = "0.015773";
    const price = "711.29";
    const raw = new Money(amount).mul(price);
    const ui = new Money(toUiAmount(amount, multiplier)).mul(toUiPrice(price, multiplier));
    expect(ui.toDecimalPlaces(30).toFixed()).toBe(raw.toDecimalPlaces(30).toFixed());
  });

  it("prices the UI token at raw price / multiplier", () => {
    expect(new Money(toUiPrice("711.29", "8")).toFixed(6)).toBe("88.911250");
  });
});

describe("an amount of base units", () => {
  it.each([
    ["a split of 8, in force", mint("8", "8", 0), 15_773n, "0.015773", "0.126184"],
    ["a dividend factor, in force after its time", mint("1", "1.0261"), 15_773n, "0.015773", "0.016184"],
    ["the same mint before the dividend", mint("1", "1.0261"), 15_773n, "0.015773", "0.015773"],
    ["a token without the extension", null, 15_773n, "0.015773", "0.015773"],
  ])("%s", (name, scaledUi, units, raw, ui) => {
    const at = name.includes("before") ? EFFECTIVE - 1 : EFFECTIVE + 1;
    expect(amountOfUnits(String(units), 6, scaledUi, at)).toMatchObject({ raw, ui });
  });
});

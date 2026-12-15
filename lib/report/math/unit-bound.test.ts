import { describe, expect, it } from "vitest";
import { assumedUnitBoundUsd } from "./unit-bound";
import { TOKEN_A, USDC } from "@/tests/support/report-helpers";
import type { SwapScaledUi } from "../types";

// The NVDAx swap of issue #191: sold worth 5.02281, bought worth 5.01755, multiplier 1.0028200945446666.
const MULTIPLIER = "1.0028200945446666";
const entry = (unit: "converted" | "converted_assumed" | "already_ui", mint: string): SwapScaledUi => ({
  mint,
  unit,
  multiplier: MULTIPLIER,
  readAt: "2026-12-09T00:00:00.000Z",
  basis: "in_force",
});
const sell = (scaledUi: SwapScaledUi[]) => ({
  swap: { sold: { address: TOKEN_A, amount: "1" }, scaledUi },
  valueIn: "5.02281",
  valueOut: "5.01755",
});

describe("assumedUnitBoundUsd", () => {
  it("is the move that takes the cost of the swap of issue #191 from +0.00526 to -0.00887 USD (0.01413 on the rounded figures)", () => {
    const bound = assumedUnitBoundUsd(sell([entry("converted_assumed", TOKEN_A)]));
    expect(bound.toDecimalPlaces(5).toString()).toBe("0.01412");
  });

  it.each([
    ["a unit the transaction settled as raw", [entry("converted", TOKEN_A)], "0"],
    ["a unit the transaction settled as the wallet's", [entry("already_ui", TOKEN_A)], "0"],
    ["a swap with no scaled token", undefined, "0"],
    ["an assumed unit on the bought side, worth 5.01755", [entry("converted_assumed", USDC)], "0.01411"],
  ])("%s", (_name, scaledUi, expected) => {
    expect(
      assumedUnitBoundUsd(sell(scaledUi ?? []))
        .toDecimalPlaces(5)
        .toString(),
    ).toBe(expected);
  });
});

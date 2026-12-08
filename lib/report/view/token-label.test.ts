import { describe, expect, it } from "vitest";
import { tokenLabel } from "./token-label";

const MINT = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

describe("tokenLabel", () => {
  it.each([
    [
      "a token Coingecko names: its symbol and the mint tail, so a look-alike differs",
      { [MINT]: "Bonk" },
      "Bonk DezX…B263",
    ],
    ["a token with no symbol: the shortened mint", {}, "DezX…B263"],
  ])("is %s", (_name, symbols, expected) => {
    expect(tokenLabel(MINT, symbols)).toBe(expected);
  });
});

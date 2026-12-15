import { describe, expect, it } from "vitest";
import { sampleAddress } from "@/tests/support/solana-samples";
import { stockOfMint, tokenizedStocksSchema } from "./stocks";

const MINT = sampleAddress(1);
const OTHER = sampleAddress(2);

describe("tokenizedStocksSchema", () => {
  it("reads mint:TICKER:Company entries and an empty value as none", () => {
    expect(tokenizedStocksSchema.parse(` ${MINT}:NVDA:Nvidia , ${OTHER}:BRK.B:Berkshire Hathaway `)).toEqual([
      { mint: MINT, ticker: "NVDA", company: "Nvidia" },
      { mint: OTHER, ticker: "BRK.B", company: "Berkshire Hathaway" },
    ]);
    expect(tokenizedStocksSchema.parse("")).toEqual([]);
  });

  it.each([
    ["a mint that is not an address", "nope:NVDA:Nvidia"],
    ["a lowercase ticker", `${MINT}:nvda:Nvidia`],
    ["a company under 3 characters, which Angler's search refuses", `${MINT}:NVDA:AI`],
    ["an entry without a company", `${MINT}:NVDA`],
    ["a mint listed twice", `${MINT}:NVDA:Nvidia,${MINT}:TSLA:Tesla`],
  ])("refuses %s", (_name, text) => {
    expect(tokenizedStocksSchema.safeParse(text).success).toBe(false);
  });
});

describe("stockOfMint", () => {
  it("finds the stock of a mint and none for another", () => {
    const stocks = tokenizedStocksSchema.parse(`${MINT}:NVDA:Nvidia`);
    expect(stockOfMint(stocks, MINT)?.ticker).toBe("NVDA");
    expect(stockOfMint(stocks, OTHER)).toBeUndefined();
  });
});

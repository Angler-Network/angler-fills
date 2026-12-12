import { describe, expect, it } from "vitest";
import type { ExampleResult } from "@/lib/coingecko/manifest";
import { exampleBasisText, exampleCards, exampleResultText, newsExample } from "./example-cards";

const A = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const B = "FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS";

const result = (address: string, overrides: Partial<ExampleResult> = {}): ExampleResult => ({
  label: "Memecoin seller",
  address,
  pickedBy: "rule",
  recordedAt: "2026-12-12T10:00:00.000Z",
  window: { from: "2026-11-13T10:00", to: "2026-12-12T10:00" },
  swaps: 30,
  pricedSwaps: 29,
  valueIn: "18844.69",
  totalCost: "151.0532",
  costBps: "80.2",
  swapsWithoutNetworkFee: 0,
  swapsWithNews: null,
  ...overrides,
});

describe("example cards", () => {
  const cards = exampleCards(
    [
      { label: "Memecoin seller", address: A },
      { label: null, address: B },
    ],
    [result(A)],
  );

  it("joins each configured wallet to the result recorded for its address, and names an unlabelled one by its address", () => {
    expect(cards.map((card) => [card.name, card.result?.address ?? null])).toEqual([
      ["Memecoin seller", A],
      ["FapK…pBxS", null],
    ]);
  });

  it("says what the wallet paid, over how many swaps, and what the rate is of", () => {
    expect(exampleResultText(result(A))).toBe("$151.05 on 30 swaps");
    expect(exampleBasisText(result(A))).toBe("0.80% (80.2 bps) of $18,844.69 sold; 1 swap not priced");
    expect(exampleBasisText(result(A, { pricedSwaps: 30, swapsWithoutNetworkFee: 2 }))).toBe(
      "0.80% (80.2 bps) of $18,844.69 sold; 2 fees not read",
    );
    expect(exampleBasisText(result(A, { pricedSwaps: 30 }))).toBe("0.80% (80.2 bps) of $18,844.69 sold");
  });

  it("offers a wallet with no news match the first other example that has one", () => {
    const withNews = exampleCards(
      [
        { label: "A", address: A },
        { label: "B", address: B },
      ],
      [result(A, { swapsWithNews: 0 }), result(B, { swapsWithNews: 3 })],
    );
    expect(newsExample(withNews, A)).toEqual({ address: B, name: "B" });
    expect(newsExample(withNews, B)).toBeNull();
  });
});

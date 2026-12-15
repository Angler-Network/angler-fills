import { describe, expect, it } from "vitest";
import type { ExampleResult } from "@/lib/coingecko/recording/manifest";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { exampleBasisText, exampleCards, exampleResultText, exampleTimeText, newsExample } from "./example-cards";
import { sampleReport } from "@/tests/support/report-sample";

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

const NONE_BUILT = new Map<string, WalletReport>();

describe("example cards", () => {
  const wallets = [
    { label: "Memecoin seller", address: A },
    { label: null, address: B },
  ];
  const built = { ...sampleReport(), dataAsOf: "2026-12-13T10:05:00.000Z" };

  it.each([
    [
      "the recorded result, labelled as the recorded example, when the server keeps no report",
      NONE_BUILT,
      [
        ["Memecoin seller", "$151.05 on 30 swaps", "Recorded example 12 Dec 2026, 10:00 UTC"],
        ["FapK…pBxS", null, null],
      ],
    ],
    [
      "a report the server built and still keeps, labelled with when it was last built, over the recording",
      new Map([[A, built]]),
      [
        ["Memecoin seller", "$8.76 on 7 swaps", "Last built 13 Dec 2026, 10:05 UTC"],
        ["FapK…pBxS", null, null],
      ],
    ],
    [
      "a kept report for a wallet the recorder did not read",
      new Map([[B, built]]),
      [
        ["Memecoin seller", "$151.05 on 30 swaps", "Recorded example 12 Dec 2026, 10:00 UTC"],
        ["FapK…pBxS", "$8.76 on 7 swaps", "Last built 13 Dec 2026, 10:05 UTC"],
      ],
    ],
  ])("shows %s", (_name, kept, expected) => {
    const shown = exampleCards(wallets, [result(A)], kept).map(({ name, result: figures }) => [
      name,
      figures === null ? null : exampleResultText(figures),
      figures === null ? null : exampleTimeText(figures),
    ]);
    expect(shown).toEqual(expected);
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
      NONE_BUILT,
    );
    expect(newsExample(withNews, A)).toEqual({ address: B, name: "B" });
    expect(newsExample(withNews, B)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { emptyReportText } from "./empty-report";

const window = { from: "2026-11-09T12:00", to: "2026-12-08T12:00" };
const report = (rowCount: number, excludedAnomalous: number) =>
  ({ rows: new Array(rowCount).fill({}), window, totals: { excludedAnomalous } }) as Parameters<
    typeof emptyReportText
  >[0];

describe("emptyReportText", () => {
  it.each([
    [
      "a wallet with no trade",
      report(0, 0),
      "No swaps found for this wallet between 9 Nov 2026, 12:00 UTC and 8 Dec 2026, 12:00 UTC.",
    ],
    [
      "a wallet whose only trades are anomalous",
      report(0, 2),
      "No swaps found for this wallet between 9 Nov 2026, 12:00 UTC and 8 Dec 2026, 12:00 UTC. Coingecko flags 2 trades of this wallet as anomalous; they are not in the report.",
    ],
    ["a wallet with swaps", report(3, 0), null],
  ])("is right for %s", (_name, input, expected) => {
    expect(emptyReportText(input)).toBe(expected);
  });
});

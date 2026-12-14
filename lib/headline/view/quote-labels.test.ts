import { describe, expect, it } from "vitest";
import { backtestQuoteLabel, freshQuoteLabel } from "./quote-labels";

describe("the labels that keep the backtest's quote apart from a fresh one", () => {
  it.each([
    ["the backtest's quote", backtestQuoteLabel, "2026-12-14T10:35:42.000Z", "Backtest quote (10:35 UTC)"],
    [
      "a quote read later",
      freshQuoteLabel,
      "2026-12-14T10:48:05.000Z",
      "Fresh quote (10:48 UTC) · does not change the backtest",
    ],
    ["a time just before midnight", backtestQuoteLabel, "2026-12-14T23:59:59.999Z", "Backtest quote (23:59 UTC)"],
  ])("labels %s", (_name, label, iso, expected) => {
    expect(label(iso)).toBe(expected);
  });
});

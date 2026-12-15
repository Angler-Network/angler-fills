import { describe, expect, it } from "vitest";
import { pastMove, shareDoneAt } from "./share";
import { at, candle, PARAMS, sampleItem } from "@/tests/support/gauge-helpers";

describe("pastMove", () => {
  const priced = (p0: string, pH: string) => ({ status: "priced", item: { p0, pH } });

  it.each([
    ["a rise", [candle(0, "100"), candle(60, "110")], at(0), priced("100", "110")],
    ["a fall", [candle(0, "100"), candle(60, "90")], at(0), priced("100", "90")],
    // The candle that opens at minute 0 already contains a publication at minute 1: p0 is the next one.
    [
      "a candle that contains the publication is not p0",
      [candle(0, "90"), candle(2, "100"), candle(62, "110")],
      at(1),
      priced("100", "110"),
    ],
    ["exactly the minimum move", [candle(0, "100"), candle(60, "101")], at(0), priced("100", "101")],
    ["just under the minimum move", [candle(0, "100"), candle(60, "100.99")], at(0), { status: "small_move" }],
    ["no candle at the end of the horizon", [candle(0, "100"), candle(80, "110")], at(0), { status: "no_price" }],
    ["no candle at all", [], at(0), { status: "no_price" }],
  ])("%s", (_name, candles, publishedAt, expected) => {
    expect(pastMove(candles, publishedAt, PARAMS)).toMatchObject(expected);
  });
});

describe("shareDoneAt", () => {
  // Published at minute 0, ingested at minute 1, 100 to 110 over the horizon.
  const rise = sampleItem();
  const fall = sampleItem({ pH: "90", candles: [candle(0, "100"), candle(10, "96"), candle(60, "90")] });
  const overshoot = sampleItem({ candles: [candle(0, "100"), candle(10, "120"), candle(60, "110")] });
  const against = sampleItem({ candles: [candle(0, "100"), candle(10, "95"), candle(60, "110")] });

  it.each([
    ["part of a rise", rise, 9, "0.4"],
    ["part of a fall", fall, 9, "0.4"],
    ["later in the rise", rise, 29, "0.8"],
    ["beyond the end of the move is 1", overshoot, 9, "1"],
    ["against the move is 0", against, 9, "0"],
    ["the end of the horizon counts as done", rise, 59, "1"],
    ["long after the horizon counts as done", rise, 300, "1"],
  ])("%s", (_name, item, ageMinutes, expected) => {
    expect(shareDoneAt(item, ageMinutes * 60, PARAMS)?.toFixed()).toBe(expected);
  });

  it("has no share when no candle opens within the gap of that age", () => {
    expect(shareDoneAt(sampleItem({ candles: [candle(0, "100")] }), 30 * 60, PARAMS)).toBeNull();
  });
});

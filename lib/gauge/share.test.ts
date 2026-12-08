import { describe, expect, it } from "vitest";
import { pastMove, shareDoneAt } from "./share";
import { at, candle, minuteCandles, PARAMS, sampleItem } from "./test-helpers";

describe("pastMove", () => {
  it("takes the open at publication and the open one horizon later", () => {
    const candles = [candle(0, "100"), candle(30, "105"), candle(60, "110")];
    const move = pastMove(candles, at(0), PARAMS);
    expect(move).toMatchObject({ status: "priced", item: { p0: "100", pH: "110" } });
  });

  it("starts at the first candle that opens at or after the publication, never one that contains it", () => {
    const candles = [candle(0, "90"), candle(2, "100"), candle(62, "110")];
    const move = pastMove(candles, at(1), PARAMS);
    expect(move).toMatchObject({ status: "priced", item: { p0: "100", pH: "110" } });
  });

  it("counts a fall as a move", () => {
    const move = pastMove([candle(0, "100"), candle(60, "90")], at(0), PARAMS);
    expect(move).toMatchObject({ status: "priced", item: { p0: "100", pH: "90" } });
  });

  it("leaves out an item that moved less than the limit, and keeps one at exactly the limit", () => {
    expect(pastMove([candle(0, "100"), candle(60, "100.99")], at(0), PARAMS)).toEqual({ status: "small_move" });
    expect(pastMove([candle(0, "100"), candle(60, "101")], at(0), PARAMS).status).toBe("priced");
    expect(pastMove([candle(0, "100"), candle(60, "99")], at(0), PARAMS).status).toBe("priced");
  });

  it("has no price when a point has no candle within the gap", () => {
    expect(pastMove([candle(0, "100")], at(0), PARAMS)).toEqual({ status: "no_price" });
    expect(pastMove([candle(0, "100"), candle(80, "110")], at(0), PARAMS)).toEqual({ status: "no_price" });
    expect(pastMove([], at(0), PARAMS)).toEqual({ status: "no_price" });
  });
});

describe("shareDoneAt", () => {
  const item = sampleItem();

  it("is the part of the move done at the candle of that age", () => {
    // ingested at minute 1, age 9 minutes: the open of minute 10 is 104, so 4 of the 10 are done.
    expect(shareDoneAt(item, 9 * 60, PARAMS)?.toFixed()).toBe("0.4");
    expect(shareDoneAt(item, 29 * 60, PARAMS)?.toFixed()).toBe("0.8");
  });

  it("works the same for a fall", () => {
    const fall = sampleItem({ pH: "90", candles: [candle(0, "100"), candle(10, "96"), candle(60, "90")] });
    expect(shareDoneAt(fall, 9 * 60, PARAMS)?.toFixed()).toBe("0.4");
  });

  it("clamps a price beyond the end of the move to 1", () => {
    const over = sampleItem({ candles: [candle(0, "100"), candle(10, "120"), candle(60, "110")] });
    expect(shareDoneAt(over, 9 * 60, PARAMS)?.toFixed()).toBe("1");
  });

  it("clamps a price against the move to 0", () => {
    const against = sampleItem({ candles: [candle(0, "100"), candle(10, "95"), candle(60, "110")] });
    expect(shareDoneAt(against, 9 * 60, PARAMS)?.toFixed()).toBe("0");
  });

  it("counts the move as done from the end of the horizon on", () => {
    // ingested at minute 1: age 59 minutes reaches minute 60, the end of the horizon of an item published at minute 0.
    expect(shareDoneAt(item, 59 * 60, PARAMS)?.toFixed()).toBe("1");
    expect(shareDoneAt(item, 300 * 60, PARAMS)?.toFixed()).toBe("1");
  });

  it("has no share when no candle opens within the gap of that age", () => {
    const sparse = sampleItem({ candles: minuteCandles(["100"]) });
    expect(shareDoneAt(sparse, 30 * 60, PARAMS)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { candle } from "@/tests/support/report-helpers";
import { buildTimeline } from "./timeline";

// Minute candles from 12:00 to 12:09 UTC; the close of minute m is 1 + m / 100: 1.00, 1.01, ... 1.09.
const T0 = Date.UTC(2026, 11, 12, 12, 0, 0) / 1000;
const candles = Array.from({ length: 10 }, (_, m) =>
  candle(T0 + m * 60, String(1 + (m - 1) / 100), String(1 + m / 100)),
);
const at = (minute: number, second = 0) => (T0 + minute * 60 + second) * 1000;

describe("buildTimeline", () => {
  it("prices each moment at the close of the last full minute before it and measures the move since publication", () => {
    const steps = buildTimeline(
      [
        { key: "published", atMs: at(2, 30) },
        { key: "received", atMs: at(3, 15.5) },
        { key: "matched", atMs: at(5, 1) },
        { key: "sent", atMs: at(7, 40.25) },
        { key: "landed", atMs: at(8, 2) },
      ],
      candles,
      "buy",
      15,
    );
    expect(steps.map((step) => [step.key, step.price?.price, step.moveBps, step.secondsFromPrevious])).toEqual([
      ["published", "1.01", "0", null],
      ["received", "1.02", "99.01", "45.5"],
      ["matched", "1.04", "297.03", "105.5"],
      ["sent", "1.06", "495.05", "159.25"],
      ["landed", "1.07", "594.06", "21.75"],
    ]);
    expect(steps.at(-1)?.secondsFromPublished).toBe("332");
  });

  it("counts a fall as the move already in the price for a sell", () => {
    const [, received] = buildTimeline(
      [
        { key: "published", atMs: at(2, 30) },
        { key: "received", atMs: at(3, 15) },
      ],
      candles,
      "sell",
      15,
    );
    expect(received?.moveBps).toBe("-99.01");
  });

  it("shows a moment that was not recorded as missing, not as zero, and skips it in the gaps", () => {
    const steps = buildTimeline(
      [
        { key: "published", atMs: at(2) },
        { key: "matched", atMs: null },
        { key: "sent", atMs: at(4) },
      ],
      candles,
      "buy",
      15,
    );
    expect(steps[1]).toMatchObject({ at: null, price: null, moveBps: null, secondsFromPrevious: null });
    expect(steps[2]?.secondsFromPrevious).toBe("120");
  });

  it("leaves the move out when the publication has no candle near it", () => {
    const steps = buildTimeline(
      [
        { key: "published", atMs: at(-60) },
        { key: "received", atMs: at(3) },
      ],
      candles,
      "buy",
      15,
    );
    expect(steps.map((step) => step.moveBps)).toEqual([null, null]);
    expect(steps[1]?.price?.price).toBe("1.02");
  });
});

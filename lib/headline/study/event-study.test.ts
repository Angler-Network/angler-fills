import { describe, expect, it } from "vitest";
import { usableCloses } from "../../shared/market/entry-exit";
import { at, minuteCandles, news } from "@/tests/support/headline-helpers";
import { eventStudy, pathMinutes, type StudyInput } from "./event-study";

// Every minute closes at 1, except 1.01 at minute 6 and 0.99 at minute 16: from an entry at minute 1, +100 bps after 5 minutes and -100 after 15.
const candles = usableCloses(minuteCandles(40, { 6: "1.01", 16: "0.99" }).map((candle) => ({ ...candle })));

const base: StudyInput = {
  items: [news("a", at(1), { importanceScore: 30 })],
  candles,
  gapMinutes: 2,
  minImportance: 30,
  horizons: [5, 15],
  pathStepMinutes: 5,
  bucketStarts: [45],
  roundTripBps: "20",
};

describe("pathMinutes", () => {
  it("steps from the entry to the last horizon and keeps every horizon", () => {
    expect(pathMinutes([5, 15, 60], 5)).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]);
    expect(pathMinutes([7, 20], 10)).toEqual([0, 7, 10, 20]);
  });
});

describe("eventStudy", () => {
  it("measures the move from the entry price to the price after each horizon, in bps", () => {
    const study = eventStudy(base);
    expect(study.all.priced).toBe(1);
    expect(study.all.byHorizon).toEqual([
      { minutes: 5, n: 1, median: "100", q1: "100", q3: "100" },
      { minutes: 15, n: 1, median: "-100", q1: "-100", q3: "-100" },
    ]);
    expect(study.roundTripBps).toBe("20");
    expect(study.path.find((point) => point.minutes === 0)).toMatchObject({ n: 1, median: "0" });
  });

  it("groups the headlines by importance from the rule's minimum, and counts each group on its own", () => {
    const study = eventStudy({
      ...base,
      items: [
        news("a", at(1), { importanceScore: 30 }),
        news("b", at(1), { importanceScore: 44 }),
        news("c", at(1), { importanceScore: 45 }),
      ],
    });
    expect(study.buckets.map(({ from, to, priced }) => [from, to, priced])).toEqual([
      [30, 44, 2],
      [45, null, 1],
    ]);
  });

  it("leaves a headline with no entry price out of every count, and a missing point out of its own figure only", () => {
    const study = eventStudy({ ...base, items: [...base.items, news("late-night", at(300), { importanceScore: 30 })] });
    expect(study.all.priced).toBe(1);
    const noExit = eventStudy({ ...base, items: [news("z", at(38), { importanceScore: 30 })] });
    expect(noExit.all).toMatchObject({
      priced: 1,
      byHorizon: [
        { minutes: 5, n: 0, median: null },
        { minutes: 15, n: 0 },
      ],
    });
  });

  it("starts no bucket below the rule's minimum", () => {
    const study = eventStudy({ ...base, minImportance: 60, bucketStarts: [45, 60, 80] });
    expect(study.buckets.map(({ from }) => from)).toEqual([60, 80]);
  });
});

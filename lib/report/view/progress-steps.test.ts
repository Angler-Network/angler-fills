import { describe, expect, it } from "vitest";
import type { ReportProgress } from "../schema/progress";
import { progressLine, progressSteps } from "./progress-steps";

const base: ReportProgress = { step: "idle", tradesRead: null, feesRead: 0, feesTotal: null, swapsPriced: 0 };

describe("progressSteps", () => {
  it.each([
    [
      "no answer yet",
      null,
      ["pending", "pending", "pending", "pending"],
      "Waiting for the server to start the report.",
    ],
    [
      "no build running",
      base,
      ["pending", "pending", "pending", "pending"],
      "Waiting for the server to start the report.",
    ],
    [
      "reading fees",
      { ...base, step: "fees", tradesRead: 30, feesRead: 12, feesTotal: 25 },
      ["done", "active", "pending", "pending"],
      "Reading network fees: 12 of 25 transactions",
    ],
    [
      "pricing swaps",
      { ...base, step: "market", tradesRead: 30, feesRead: 25, feesTotal: 25, swapsPriced: 12 },
      ["done", "done", "active", "pending"],
      "Pricing each swap against the market: 12 of 30 swaps",
    ],
    [
      "matching news",
      { ...base, step: "news", tradesRead: 1, feesRead: 1, feesTotal: 1, swapsPriced: 1 },
      ["done", "done", "done", "active"],
      "Matching news to the swaps",
    ],
  ] as const)("with %s, says only what happened", (_name, progress, states, line) => {
    const steps = progressSteps(progress);
    expect(steps.map((step) => step.state)).toEqual(states);
    expect(progressLine(steps)).toBe(line);
  });

  it("gives a count to a step that is done or active and none to one that has not started", () => {
    const steps = progressSteps({
      ...base,
      step: "market",
      tradesRead: 30,
      feesRead: 25,
      feesTotal: 25,
      swapsPriced: 12,
    });
    expect(steps.map((step) => step.detail)).toEqual([
      "30 swaps read",
      "25 of 25 transactions",
      "12 of 30 swaps",
      null,
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { costLevel } from "./cost-level";

const LEVELS = { mediumBps: 50, highBps: 150 };

describe("costLevel", () => {
  it.each([
    { bps: "0", thin: false, level: "low" },
    { bps: "49.9", thin: false, level: "low" },
    { bps: "50", thin: false, level: "medium" },
    { bps: "150", thin: false, level: "medium" },
    { bps: "150.1", thin: false, level: "high" },
    { bps: "7.2", thin: true, level: "high" },
  ])("$bps bps, thin pool $thin is $level", ({ bps, thin, level }) => {
    expect(costLevel(bps, thin, LEVELS)).toBe(level);
  });
});

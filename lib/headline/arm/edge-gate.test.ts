import { describe, expect, it } from "vitest";
import { EDGE_NOT_CONFIRMED, edgeArmBlock, edgeGateOf } from "./edge-gate";

const MIN_SAMPLE = 10;

describe("edge gate of arming", () => {
  it.each([
    ["a sample at the minimum is checked", 10, "-12.5", false, { checked: true }, null],
    ["a sample above the minimum is checked, whatever the box", 25, "40", true, { checked: true }, null],
    [
      "a sample under the minimum waits for the box",
      9,
      "80",
      false,
      { checked: false, n: 9, minSample: 10 },
      EDGE_NOT_CONFIRMED,
    ],
    [
      "a sample under the minimum arms once the box is ticked",
      4,
      "80",
      true,
      { checked: false, n: 4, minSample: 10 },
      null,
    ],
    [
      "no priced headline waits for the box",
      0,
      null,
      false,
      { checked: false, n: 0, minSample: 10 },
      EDGE_NOT_CONFIRMED,
    ],
  ] as const)("%s", (_name, n, medianMoveBps, confirmed, gate, block) => {
    const found = edgeGateOf({ n, minSample: MIN_SAMPLE, medianMoveBps, holdingMinutes: 60 });
    expect(found).toEqual(gate);
    expect(edgeArmBlock(found, confirmed)).toBe(block);
  });
});

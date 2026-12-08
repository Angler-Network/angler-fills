import { describe, expect, it } from "vitest";
import { RpcGate } from "./rpc-gate";

const SETTINGS = { minIntervalMs: 100, coolDownBaseMs: 500, coolDownMaxMs: 2000 };

/** A clock that only the gate's waits move, and a random draw of 0 so a pause is the fixed half of its ceiling. */
function gateAt(settings = SETTINGS) {
  let now = 0;
  const gate = new RpcGate(
    settings,
    () => now,
    async (ms) => {
      now += ms;
    },
    () => 0,
  );
  return { gate, at: () => now };
}

type Step = "call" | "limited" | "served";
type Case = [name: string, steps: Step[], starts: number[], settings?: typeof SETTINGS];

/** The time each call started, after the steps in order. */
async function startsAfter(steps: readonly Step[], settings = SETTINGS): Promise<number[]> {
  const { gate, at } = gateAt(settings);
  const starts: number[] = [];
  for (const step of steps) {
    if (step === "limited") gate.limited();
    else if (step === "served") gate.served();
    else if (await gate.enter(Number.POSITIVE_INFINITY)) starts.push(at());
  }
  return starts;
}

describe("RpcGate", () => {
  it.each<Case>([
    ["calls start one interval apart", ["call", "call", "call"], [0, 100, 200]],
    ["a limited call pauses the next one, half of the base pause at least", ["call", "limited", "call"], [0, 250]],
    [
      "the pause doubles with each limited call in a row, up to the maximum",
      ["call", "limited", "call", "limited", "call", "limited", "call", "limited", "call"],
      [0, 250, 750, 1750, 2750],
    ],
    [
      "a served call starts the pauses again from the shortest",
      ["call", "limited", "call", "served", "limited", "call"],
      [0, 250, 500],
    ],
    ["no pacing when the interval is 0", ["call", "call"], [0, 0], { ...SETTINGS, minIntervalMs: 0 }],
  ])("%s", async (_name, steps, expected, settings) => {
    expect(await startsAfter(steps, settings)).toEqual(expected);
  });

  it("starts no call that could not start within the time left, and does not wait for it", async () => {
    const { gate, at } = gateAt();
    expect(await gate.enter(1000)).toBe(true);
    gate.limited();
    expect(await gate.enter(250)).toBe(false);
    expect(at()).toBe(0);
    expect(await gate.enter(251)).toBe(true);
    expect(at()).toBe(250);
  });
});

import { describe, expect, it } from "vitest";
import { computeUnitLimit, loadedBytesLimit, MAX_COMPUTE_UNITS, MAX_LOADED_BYTES, priorityPrice } from "./limits";

const MIB = 1024 * 1024;
const COMPUTE = { marginPercent: 15, marginUnits: 20_000, minUnits: 200_000 };
const LOADED = { marginPercent: 25, marginBytes: 16_384, minBytes: MIB };
const PRIORITY = { percentile: 75, minMicroLamports: 20_000, maxLamports: 500_000 };

describe("the compute unit limit of a swap", () => {
  it.each([
    ["a swap that used 106,967 units, as one did on 8 December: the floor holds", 106_967, 200_000],
    ["a swap that used 300,000 units: used + 15% + 20,000", 300_000, 365_000],
    ["a swap that used 1,000,001 units: rounded up", 1_000_001, 1_170_002],
    ["a swap that used what the ceiling allows: the ceiling holds", 1_390_000, MAX_COMPUTE_UNITS],
  ])("%s", (_name, used, limit) => {
    expect(computeUnitLimit(used, COMPUTE)).toBe(limit);
  });
});

describe("the loaded account data limit of a swap", () => {
  it.each([
    ["a simulation that loaded 13,796,163 bytes: loaded + 25% + 16 KB", 13_796_163, 17_261_588],
    ["a simulation that loaded 100,000 bytes: the 1 MiB floor holds", 100_000, MIB],
    ["a simulation that loaded 60 MiB: the ceiling holds", 60 * MIB, MAX_LOADED_BYTES],
    [
      "a simulation that did not say: the limit is the ceiling, which the runtime applies anyway",
      null,
      MAX_LOADED_BYTES,
    ],
  ])("%s", (_name, loaded, limit) => {
    expect(loadedBytesLimit(loaded, LOADED)).toBe(limit);
  });
});

describe("the compute unit price of a swap", () => {
  it.each([
    ["no recent fees at all: the floor", [], 200_000, 20_000n],
    ["only slots nobody paid in: the floor", [0, 0, 0], 200_000, 20_000n],
    ["fees below the floor: the floor", [100, 500, 900, 1_000], 200_000, 20_000n],
    [
      "four paid fees: the 75th percentile, 100,000 (zeros left out)",
      [0, 30_000, 40_000, 50_000, 100_000, 0],
      200_000,
      100_000n,
    ],
    ["the fees in any order", [100_000, 50_000, 30_000, 40_000], 200_000, 100_000n],
    ["one paid fee: that fee", [70_000], 200_000, 70_000n],
    [
      "a fee so high that 200,000 units would cost over 0.0005 SOL: capped at 2,500,000",
      [9_000_000],
      200_000,
      2_500_000n,
    ],
    ["the same fee over 1,000,000 units: capped at 500", [9_000_000], 1_000_000, 500_000n],
  ])("%s", (_name, fees, units, price) => {
    expect(priorityPrice(fees, units, PRIORITY)).toBe(price);
  });

  it.each([
    ["a floor above what the cap allows: the cap wins", 20_000, 10_000, 1_400_000, 7_142n],
    ["a floor the cap allows: the floor", 20_000, 500_000, 1_400_000, 20_000n],
  ])("%s", (_name, minMicroLamports, maxLamports, units, price) => {
    expect(priorityPrice([100, 200], units, { ...PRIORITY, minMicroLamports, maxLamports })).toBe(price);
  });
});

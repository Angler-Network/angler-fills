import { expect, it } from "vitest";
import { headlineFields } from "./article";

const item = (coins: string[]) => ({ title: "A headline", coins });

it.each([
  ["lists each coin once", ["ICE", "ICE", "SOL", "JUP"], "JUP", ["JUP", "ICE", "SOL"]],
  [
    "puts the matched coin first, whatever its place",
    ["RAY", "WLD", "TAO", "AAVE", "VIRTUAL", "JUP"],
    "JUP",
    ["JUP", "RAY", "WLD", "TAO", "AAVE", "VIRTUAL"],
  ],
  ["keeps the order of the others", ["SOL", "BONK"], "jup", ["SOL", "BONK"]],
])("%s", (_name, coins, matched, expected) => {
  expect(headlineFields(item(coins), matched).coins).toEqual(expected);
});

it("carries the original title and the language only when they are set", () => {
  expect(headlineFields({ ...item([]), language: "zh" }, "JUP")).toEqual({
    title: "A headline",
    coins: [],
    language: "zh",
  });
  expect(headlineFields({ ...item([]), originalTitle: "原", language: "zh" }, "JUP")).toMatchObject({
    originalTitle: "原",
  });
});

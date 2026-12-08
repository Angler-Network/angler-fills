import { describe, expect, it } from "vitest";
import { readTokenParam } from "./token-param";

const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

describe("readTokenParam", () => {
  it.each([
    ["no token", undefined, { kind: "default" }],
    ["an empty token", "", { kind: "default" }],
    ["a mint", JUP, { kind: "mint", mint: JUP }],
    ["two tokens: the first", [JUP, USDC], { kind: "mint", mint: JUP }],
    ["two tokens, the first empty", ["", USDC], { kind: "default" }],
    ["text that is no address", "abc", { kind: "invalid" }],
    ["two tokens, the first no address", ["abc", JUP], { kind: "invalid" }],
  ])("reads %s", (_name, value, expected) => {
    expect(readTokenParam(value)).toEqual(expected);
  });
});

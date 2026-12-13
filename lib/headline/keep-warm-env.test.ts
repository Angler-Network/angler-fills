import { describe, expect, it } from "vitest";
import { ruleQueryList, utcHoursSchema } from "./keep-warm-env";

const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const rule = (maxCostBps: string) =>
  `token=${JUP}&side=buy&minImportance=20&keyword=&sizeUsd=1000&holdingMinutes=60&maxCostBps=${maxCostBps}`;

describe("ruleQueryList", () => {
  it("reads each query string as the backtest route reads it", () => {
    expect(ruleQueryList.parse(`${rule("10")}, ${rule("100")}`)).toEqual([
      {
        token: JUP,
        side: "buy",
        minImportance: 20,
        keyword: "",
        sizeUsd: "1000",
        holdingMinutes: 60,
        maxCostBps: "10",
      },
      {
        token: JUP,
        side: "buy",
        minImportance: 20,
        keyword: "",
        sizeUsd: "1000",
        holdingMinutes: 60,
        maxCostBps: "100",
      },
    ]);
  });

  it.each([
    ["blank: no rule", "", true],
    ["a rule without its cost limit", rule("10").replace("&maxCostBps=10", ""), false],
    ["a rule with a token that is not an address", rule("10").replace(JUP, "JUP"), false],
  ])("%s", (_case, text, valid) => {
    expect(ruleQueryList.safeParse(text).success).toBe(valid);
  });
});

describe("utcHoursSchema", () => {
  it.each([
    ["6-10", { from: 6, to: 10 }],
    ["0-24", { from: 0, to: 24 }],
    ["10-6", null],
    ["6-6", null],
    ["6-25", null],
    ["6", null],
    ["", null],
  ])("%s", (text, expected) => {
    const parsed = utcHoursSchema.safeParse(text);
    expect(parsed.success ? parsed.data : null).toEqual(expected);
  });
});

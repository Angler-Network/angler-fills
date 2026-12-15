import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { RULE } from "@/tests/support/headline-helpers";
import { lockDocument, lockHash, memoText } from "./document";

const input = { rule: RULE, windowDays: 180, commit: "76e1a62" };

describe("the rule lock document", () => {
  it("is the same text for the same rule, whatever the order of its fields", () => {
    const reordered = Object.fromEntries(Object.entries(RULE).reverse()) as typeof RULE;
    expect(lockDocument({ ...input, rule: reordered })).toBe(lockDocument(input));
  });

  it.each([
    ["the size", { rule: { ...RULE, sizeUsd: "1001" } }],
    ["the holding time", { rule: { ...RULE, holdingMinutes: 11 } }],
    ["the window", { windowDays: 90 }],
    ["the code", { commit: "a213f18" }],
  ])("changes its hash when %s changes", (_name, change) => {
    expect(lockHash(lockDocument({ ...input, ...change }))).not.toBe(lockHash(lockDocument(input)));
  });

  it("hashes to what sha256sum prints for the text the page shows", () => {
    const document = lockDocument(input);
    const printed = execFileSync("sha256sum", { input: document }).toString().split(" ")[0];
    expect(lockHash(document)).toBe(printed);
    expect(memoText(lockHash(document))).toBe(`angler-fills rule-lock v1 sha256:${printed}`);
  });
});

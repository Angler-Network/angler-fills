import { describe, expect, it } from "vitest";
import { RULE } from "@/lib/headline/test-helpers";
import { ruleSummary } from "./rule-summary";

describe("ruleSummary", () => {
  it("names the side and the keyword the rule trades on", () => {
    expect(ruleSummary({ ...RULE, side: "sell", keyword: "listing" })).toMatch(
      /^sell Toke…1111 on news of importance 50 or more with "listing" in the headline, /,
    );
    expect(ruleSummary(RULE)).toMatch(/^buy Toke…1111 on news of importance 50 or more, /);
  });
});

import { describe, expect, it } from "vitest";
import { RULE } from "@/tests/support/headline-helpers";
import { ruleSummary } from "./rule-summary";

describe("ruleSummary", () => {
  it("names the side and the keyword the rule trades on", () => {
    expect(ruleSummary({ ...RULE, side: "sell", keyword: "listing" }, "TOKE")).toMatch(
      /^sell TOKE on news of importance 50 or more with "listing" in the headline, /,
    );
    expect(ruleSummary(RULE, "TOKE")).toMatch(/^buy TOKE on news of importance 50 or more, /);
  });
});

import { describe, expect, it } from "vitest";
import { tokenHint } from "./rule-form";

describe("tokenHint", () => {
  it.each([
    ["live mode", false, 0, /Search a token below, or paste its mint/],
    ["the demo with recorded tokens", true, 3, /Pick a recorded token below/],
    [
      "the demo with none recorded: no pointer to buttons that are not there",
      true,
      0,
      /^(?!.*Pick a recorded).*use live mode/,
    ],
  ])("for %s says what is true", (_name, demoMode, recorded, expected) => {
    expect(tokenHint(demoMode, recorded)).toMatch(expected);
  });
});

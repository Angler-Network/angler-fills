import { describe, expect, it } from "vitest";
import { quoteBadge } from "./quote-badge";

const FETCHED_AT = 1_000_000;
const MAX_AGE = 30;

describe("quoteBadge", () => {
  it.each([
    ["on arrival", FETCHED_AT, "Fresh, 30 seconds left"],
    [
      "a clock that is behind the browser's tick, so the quote cannot show more than its validity",
      FETCHED_AT - 900,
      "Fresh, 30 seconds left",
    ],
    ["a fraction of a second after arrival", FETCHED_AT + 100, "Fresh, 30 seconds left"],
    ["10.5 s later", FETCHED_AT + 10_500, "Fresh, 20 seconds left"],
    ["one second before the end of its validity", FETCHED_AT + 29_000, "Fresh, 1 second left"],
    ["at the end of its validity", FETCHED_AT + 30_000, "Fresh, 0 seconds left"],
    ["a tick that arrives late", FETCHED_AT + 31_000, "Fresh, 0 seconds left"],
  ])("says how long a ready quote stays valid: %s", (_name, now, text) => {
    expect(quoteBadge({ status: "ready", fetchedAt: FETCHED_AT }, MAX_AGE, now)).toEqual({ tone: "live", text });
  });

  it.each([
    ["expired", "warn", "Expired"],
    ["error", "warn", "Failed"],
    ["loading", "neutral", "Refreshing"],
  ] as const)("names the %s state", (status, tone, text) => {
    expect(quoteBadge({ status }, MAX_AGE, FETCHED_AT)).toEqual({ tone, text });
  });
});

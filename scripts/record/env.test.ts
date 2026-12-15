import { describe, expect, it } from "vitest";
import { reportEnv } from "@/tests/support/report-env";
import { parseRecorderEnv } from "./env";

describe("parseRecorderEnv", () => {
  it.each(["COINGECKO_PUBLIC_BASE_URL", "COINGECKO_PUBLIC_API_BASE_URL"])("requires https for %s", (key) => {
    expect(() => parseRecorderEnv({ ...reportEnv, [key]: "http://plain.example.test" })).toThrowError(new RegExp(key));
  });

  it.each([
    ["300", 300],
    ["301", null],
    ["0", null],
  ])("bounds HEADLINE_RECORD_MAX_WINDOWS: %s", (value, expected) => {
    const parse = () => parseRecorderEnv({ ...reportEnv, HEADLINE_RECORD_MAX_WINDOWS: value }).headlineMaxWindows;
    if (expected === null) expect(parse).toThrowError(/HEADLINE_RECORD_MAX_WINDOWS/);
    else expect(parse()).toBe(expected);
  });
});

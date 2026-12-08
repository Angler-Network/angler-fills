import { describe, expect, it } from "vitest";
import { type RateLimitSettings, clientIp, createRequestLimit } from "./request-limit";

const WINDOW_SECONDS = 60;
const WINDOW_MS = WINDOW_SECONDS * 1000;
const START_MS = 1_000_000;
const PROXY_ADDRESS = "198.51.100.1";
const CALLER = "203.0.113.7";

const settings: RateLimitSettings = {
  windowSeconds: WINDOW_SECONDS,
  maxClients: 3,
  clientIpHeader: undefined,
  limits: { report: 2, swap: 3, backtest: 2, gauge: 2, arm: 2, guard: 2, spot: 2, pretrade: 2 },
};

function from(address: string): Headers {
  return new Headers({ "x-forwarded-for": address });
}

describe("request limit", () => {
  it("answers the call after the limit with the seconds left in the window", () => {
    const limit = createRequestLimit(settings);
    const path = "/api/headline/backtest";
    expect(limit(path, from(CALLER), START_MS).allowed).toBe(true);
    expect(limit(path, from(CALLER), START_MS + 1000).allowed).toBe(true);
    expect(limit(path, from(CALLER), START_MS + 20_000)).toEqual({ allowed: false, retryAfterSeconds: 40 });
  });

  it("counts again from zero when the window has passed", () => {
    const limit = createRequestLimit(settings);
    limit("/api/gauge", from(CALLER), START_MS);
    limit("/api/gauge", from(CALLER), START_MS);
    expect(limit("/api/gauge", from(CALLER), START_MS + WINDOW_MS - 1).allowed).toBe(false);
    expect(limit("/api/gauge", from(CALLER), START_MS + WINDOW_MS).allowed).toBe(true);
  });

  it("keeps a budget per route group and per client", () => {
    const limit = createRequestLimit(settings);
    limit("/api/gauge", from(CALLER), START_MS);
    limit("/api/gauge", from(CALLER), START_MS);
    expect(limit("/api/gauge", from(CALLER), START_MS).allowed).toBe(false);
    expect(limit("/api/report/Wallet111", from(CALLER), START_MS).allowed).toBe(true);
    expect(limit("/api/gauge", from("203.0.113.8"), START_MS).allowed).toBe(true);
  });

  it("gives the arm poll and its demo replay one budget, and never limits health", () => {
    const limit = createRequestLimit(settings);
    expect(limit("/api/headline/arm", from(CALLER), START_MS).allowed).toBe(true);
    expect(limit("/api/headline/replay", from(CALLER), START_MS).allowed).toBe(true);
    expect(limit("/api/headline/arm", from(CALLER), START_MS).allowed).toBe(false);
    for (let call = 0; call < 50; call += 1) {
      expect(limit("/api/health", from(CALLER), START_MS).allowed).toBe(true);
    }
  });

  it("drops the oldest client at the cap, so the memory stays bounded", () => {
    const limit = createRequestLimit({ ...settings, maxClients: 2 });
    limit("/api/gauge", from("203.0.113.1"), START_MS);
    limit("/api/gauge", from("203.0.113.1"), START_MS);
    limit("/api/gauge", from("203.0.113.2"), START_MS);
    limit("/api/gauge", from("203.0.113.3"), START_MS);
    expect(limit("/api/gauge", from("203.0.113.1"), START_MS).allowed).toBe(true);
  });
});

describe("without a trusted header", () => {
  it("counts a caller who sends its own forwarded-for as a new client each time, so the port must not be public", () => {
    const limit = createRequestLimit(settings);
    for (let call = 0; call < 10; call += 1) {
      expect(limit("/api/gauge", from(`198.51.100.${call}`), START_MS).allowed).toBe(true);
    }
  });
});

describe("clientIp", () => {
  const cases: Array<[string, Record<string, string>, string | undefined, string]> = [
    ["the trusted header when it is set", { "cf-connecting-ip": CALLER }, "cf-connecting-ip", CALLER],
    [
      "the trusted header over a forged forwarded-for",
      { "cf-connecting-ip": CALLER, "x-forwarded-for": `9.9.9.9, ${PROXY_ADDRESS}` },
      "cf-connecting-ip",
      CALLER,
    ],
    [
      "the last forwarded-for entry when the trusted header is missing",
      { "x-forwarded-for": `9.9.9.9, ${CALLER}` },
      "cf-connecting-ip",
      CALLER,
    ],
    [
      "the proxy's entry, not a forged one, when no header is trusted",
      { "cf-connecting-ip": "9.9.9.9", "x-forwarded-for": `1.2.3.4, ${CALLER}` },
      undefined,
      CALLER,
    ],
    ["one shared bucket when nothing names the client", {}, undefined, "unknown"],
  ];

  it.each(cases)("reads %s", (_name, headers, trustedHeader, expected) => {
    expect(clientIp(new Headers(headers), trustedHeader)).toBe(expected);
  });
});

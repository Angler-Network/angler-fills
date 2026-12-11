import { describe, expect, it } from "vitest";
import { createReportLimits } from "./report-limits";
import type { RateLimitSettings } from "./request-limit";

const settings: RateLimitSettings = {
  windowSeconds: 60,
  maxClients: 10,
  clientIpHeader: undefined,
  limits: { report: 2, swap: 1, backtest: 1, gauge: 1, arm: 1, guard: 1, spot: 1, pretrade: 1 },
  reportCachedPerClient: 4,
  reportBuildsGlobal: 3,
};
const PATH = "/api/report/Wallet111";
const from = (address: string) => new Headers({ "x-forwarded-for": address });
const START = 1_000_000;

describe("report limits", () => {
  it("lets a client read a cached report more often than it may build one", () => {
    const limit = createReportLimits(settings);
    const cached = Array.from({ length: 5 }, () => limit(PATH, from("203.0.113.1"), true, START).allowed);
    expect(cached).toEqual([true, true, true, true, false]);
    const built = Array.from({ length: 3 }, () => limit(PATH, from("203.0.113.1"), false, START).allowed);
    expect(built).toEqual([true, true, false]);
  });

  it("caps the builds of all clients together, with the seconds to wait", () => {
    const limit = createReportLimits(settings);
    const clients = ["203.0.113.1", "203.0.113.2", "203.0.113.3", "203.0.113.4"];
    const offsets = [0, 0, 0, 10_000];
    const answers = clients.map((client, index) => limit(PATH, from(client), false, START + (offsets[index] ?? 0)));
    expect(answers.map((answer) => answer.allowed)).toEqual([true, true, true, false]);
    expect(answers[3]).toEqual({ allowed: false, retryAfterSeconds: 50 });
    expect(limit(PATH, from("203.0.113.9"), true, START + 10_000).allowed).toBe(true);
    expect(limit(PATH, from("203.0.113.5"), false, START + 60_000).allowed).toBe(true);
  });

  it("does not spend the global budget on a client that is over its own", () => {
    const limit = createReportLimits(settings);
    for (let call = 0; call < 5; call += 1) limit(PATH, from("203.0.113.1"), false, START);
    expect(limit(PATH, from("203.0.113.2"), false, START).allowed).toBe(true);
    expect(limit(PATH, from("203.0.113.3"), false, START).allowed).toBe(false);
  });
});

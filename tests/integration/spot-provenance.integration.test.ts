import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { JUP, JUP_POOL } from "./support/addresses";
import { COINGECKO_BASE_PATH, HOSTS, useDemoEnv, useLiveEnv } from "./support/env";
import { plainMintRpc } from "./support/fake-rpc";
import { coingeckoFromFixtures, installUpstreams } from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute, type RouteName } from "./support/routes";

const SPOT_ROUTES = [
  { name: "spot/search", path: "/api/spot/search", query: { q: "JUP" } },
  { name: "spot/pools", path: "/api/spot/pools", query: { token: JUP } },
  { name: "spot/candles", path: "/api/spot/candles", query: { pool: JUP_POOL, timeframe: "hour", token: "base" } },
] as const satisfies readonly { name: RouteName; path: string; query: Record<string, string> }[];

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("where the figures of the spot routes come from", () => {
  const spot = SPOT_ROUTES;
  const NOW = new Date("2026-12-08T15:03:15.000Z");

  it.each(spot)("$name says its source and the time it read, live and in demo mode", async (route) => {
    const read = async () => {
      const answer = await answerOf(await (await loadRoute(route.name)).GET(getRequest(route.path, route.query)));
      return (answer.body as { provenance: Record<string, unknown> }).provenance;
    };

    useDemoEnv();
    installUpstreams({});
    const recordedAt = JSON.parse(
      readFileSync(path.join(process.cwd(), "fixtures", "manifest.json"), "utf8"),
    ).recordedAt;
    expect(await read()).toMatchObject({ mode: "demo", readAt: recordedAt, cacheSeconds: null });

    vi.unstubAllEnvs();
    useLiveEnv();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    installUpstreams({
      [HOSTS.coingecko]: coingeckoFromFixtures(COINGECKO_BASE_PATH),
      [HOSTS.solanaRpc]: plainMintRpc,
    });
    const live = await read();
    vi.useRealTimers();
    expect(live).toMatchObject({ mode: "live", readAt: NOW.toISOString(), cacheSeconds: 60 });
    expect(live["source"]).toMatch(/^(token pools|pool search|pool OHLCV)/);
    expect(live["endpoint"]).toMatch(/^\/onchain\//);
  });

  it.each(spot)(
    "$name says the live figures were read when Coingecko sent them, not when they were served from the cache",
    async (route) => {
      useLiveEnv();
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(NOW);
      const sentAt = new Date(NOW.getTime() - 40_000);
      const fromFixtures = coingeckoFromFixtures(COINGECKO_BASE_PATH);
      // The Next fetch cache keeps the headers of the answer: a cached one still carries the `Date` it was sent with.
      installUpstreams({
        [HOSTS.solanaRpc]: plainMintRpc,
        [HOSTS.coingecko]: async (call) => {
          const answer = await fromFixtures(call);
          return new Response(answer.body, {
            status: answer.status,
            headers: { "content-type": "application/json", date: sentAt.toUTCString() },
          });
        },
      });
      const answer = await answerOf(await (await loadRoute(route.name)).GET(getRequest(route.path, route.query)));
      vi.useRealTimers();
      expect((answer.body as { provenance: { readAt: string } }).provenance.readAt).toBe(sentAt.toISOString());
    },
  );
});

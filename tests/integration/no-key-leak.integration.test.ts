import { beforeEach, describe, expect, it, vi } from "vitest";
import { JUP, recordedAt } from "./support/addresses";
import { COINGECKO_BASE_PATH, FAKE_ANGLER_KEY, FAKE_COINGECKO_KEY, HOSTS, useLiveEnv } from "./support/env";
import { plainMintRpc } from "./support/fake-rpc";
import { jupiter } from "./support/swap";
import { coingeckoFromFixtures, installUpstreams, jsonResponse, type UpstreamHandler } from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  useLiveEnv();
});

/** The upstream answers a valid body that carries the key it was called with, in a field the browser would show. */
function echoingKey(inner: UpstreamHandler, field: string, key: string): UpstreamHandler {
  return async (call) => {
    const text = await (await inner(call)).text();
    return new Response(text.replace(new RegExp(`("${field}":\\s*")`), `$1${key} `), { status: 200 });
  };
}

describe("a key an upstream echoes back", () => {
  it("never reaches the browser from Coingecko", async () => {
    const echoed = echoingKey(coingeckoFromFixtures(COINGECKO_BASE_PATH), "name", FAKE_COINGECKO_KEY);
    installUpstreams({ [HOSTS.coingecko]: echoed, [HOSTS.solanaRpc]: plainMintRpc });
    const answer = await answerOf(
      await (await loadRoute("spot/pools")).GET(getRequest("/api/spot/pools", { token: JUP })),
    );
    expect(answer.status).toBe(503);
    expect(answer.text).not.toContain(FAKE_COINGECKO_KEY);
  });

  it("never reaches the browser from Angler", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(await recordedAt());
    const news = () =>
      jsonResponse({
        items: [
          {
            id: 1,
            title: "Jupiter news",
            importance_score: 90,
            entities: [{ type: "coin", name: "Jupiter", symbol: "JUP", confidence: 0.9 }],
            published_at: "2026-12-01T10:00:00Z",
            ingested_at: "2026-12-01T10:00:05Z",
            late: false,
          },
        ],
      });
    installUpstreams({
      [HOSTS.coingecko]: coingeckoFromFixtures(COINGECKO_BASE_PATH),
      [HOSTS.angler]: echoingKey(news, "title", FAKE_ANGLER_KEY),
      [HOSTS.solanaRpc]: plainMintRpc,
      [HOSTS.jupiter]: jupiter(),
    });
    const rule = { token: JUP, minImportance: "70", sizeUsd: "1000", holdingMinutes: "60", maxCostBps: "50" };
    const answer = await answerOf(
      await (await loadRoute("headline/backtest")).GET(getRequest("/api/headline/backtest", rule)),
    );
    expect(answer.status).toBe(503);
    expect(answer.text).not.toContain(FAKE_ANGLER_KEY);
  });
});

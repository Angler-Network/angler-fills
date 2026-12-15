import { beforeEach, describe, expect, it, vi } from "vitest";
import { gaugeSchema } from "@/lib/late-gauge/api";
import { readManifest } from "@/lib/coingecko/recording/manifest";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";
import { JUP } from "./support/addresses";
import { COINGECKO_BASE_PATH, EXAMPLE, FAKE_ANGLER_KEY, HOSTS, useDemoEnv, useLiveEnv } from "./support/env";
import {
  type UpstreamHandler,
  FAILURES,
  coingeckoFromFixtures,
  failureNames,
  installUpstreams,
  jsonResponse,
} from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";

const PATH = "/api/gauge";
const NOW = new Date("2026-12-08T12:00:00.000Z");
const MINUTE_MS = 60_000;

function newsItem(ingestedMinutesAgo: number) {
  const ingested = new Date(NOW.getTime() - ingestedMinutesAgo * MINUTE_MS);
  return {
    id: 91,
    title: "Jupiter ships a thing",
    importance_score: 85,
    coins: ["JUP"],
    entities: [{ type: "coin", name: "Jupiter", symbol: "JUP", confidence: 0.95 }],
    published_at: new Date(ingested.getTime() - 20_000).toISOString(),
    ingested_at: ingested.toISOString(),
    late: false,
  };
}

const angler =
  (items: unknown[]): UpstreamHandler =>
  ({ headers }) =>
    headers.get("authorization") === `Bearer ${FAKE_ANGLER_KEY}` ? jsonResponse({ items }) : jsonResponse({}, 401);

async function gauge(token = JUP) {
  return answerOf(await (await loadRoute("gauge")).GET(getRequest(PATH, { token })));
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("GET /api/gauge", () => {
  it.each<Record<string, string>>([{}, { token: "nope" }])("refuses the query %j", async (query) => {
    useLiveEnv();
    const { calls } = installUpstreams({});
    const answer = await answerOf(await (await loadRoute("gauge")).GET(getRequest(PATH, query)));
    expect(answer).toMatchObject({ status: 400, body: { error: "invalid_query" } });
    expect(calls).toEqual([]);
  });

  it("answers in demo mode the ready gauge of the recording: its age, its sample and the tokens in it", async () => {
    useDemoEnv();
    const { calls } = installUpstreams({});
    const { gauge: recordedGauge } = await readManifest();
    const answer = await gauge();
    expect(answer).toMatchObject({
      status: 200,
      body: {
        status: "ready",
        recorded: true,
        symbol: "JUP",
        asOf: new Date(recordedGauge?.window.to ?? "").toISOString(),
        ageSeconds: Number(EXAMPLE["GAUGE_DEMO_AGE_MINUTES"]) * SECONDS_PER_MINUTE,
      },
    });
    const ready = gaugeSchema.parse(answer.body);
    if (ready.status !== "ready") throw new Error(`the gauge is ${ready.status}`);
    expect(ready.sample.size).toBeGreaterThanOrEqual(Number(EXAMPLE["GAUGE_MIN_SAMPLE"]));
    expect(ready.sample.tokens.length).toBeGreaterThan(1);
    expect(ready.medianShare).not.toBeNull();
    expect(calls).toEqual([]);
  });

  describe("live, with Coingecko answering from the fixtures", () => {
    beforeEach(() => {
      useLiveEnv();
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(NOW);
    });

    const coingecko = () => coingeckoFromFixtures(COINGECKO_BASE_PATH);

    it("counts the age of the newest news from its ingest, not its publication", async () => {
      installUpstreams({ [HOSTS.coingecko]: coingecko(), [HOSTS.angler]: angler([newsItem(120)]) });
      expect(await gauge()).toMatchObject({
        status: 200,
        body: { status: "past_horizon", symbol: "JUP", ageSeconds: 7200, horizonMinutes: 60 },
      });
    });

    it("says there is no news in the window when Angler has none", async () => {
      installUpstreams({ [HOSTS.coingecko]: coingecko(), [HOSTS.angler]: angler([]) });
      expect(await gauge()).toMatchObject({
        status: 200,
        body: { status: "no_news", symbol: "JUP", reason: "none_in_window" },
      });
    });

    it("says the news is unavailable, with no error, when there is no Angler key", async () => {
      vi.stubEnv("ANGLER_API_KEY", "");
      installUpstreams({ [HOSTS.coingecko]: coingecko() });
      expect(await gauge()).toMatchObject({
        status: 200,
        body: { status: "news_unavailable", reason: "no_angler_key" },
      });
    });

    it.each(failureNames())("says the news failed, with no error, when Angler %s", async (failure) => {
      installUpstreams({ [HOSTS.coingecko]: coingecko(), [HOSTS.angler]: FAILURES[failure] });
      expect(await gauge()).toMatchObject({ status: 200, body: { status: "news_unavailable", reason: "news_failed" } });
    });

    it.each([
      ["answers 500", 503, "upstream_failed", "The market data service did not answer. Try again in a moment."],
      ["rate limits", 429, "rate_limited", "Market data is busy. Try again in a moment."],
      ["times out", 503, "upstream_failed", "The market data service took too long to answer. Try again in a moment."],
    ] as const)("answers a fixed text when Coingecko %s", async (failure, status, code, message) => {
      installUpstreams({ [HOSTS.coingecko]: FAILURES[failure], [HOSTS.angler]: angler([]) });
      const answer = await gauge();
      expect({ status: answer.status, body: answer.body }).toEqual({ status, body: { error: code, message } });
    });
  });
});

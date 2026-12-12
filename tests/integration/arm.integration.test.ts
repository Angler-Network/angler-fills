import { beforeEach, describe, expect, it, vi } from "vitest";
import { armAnswerSchema } from "@/lib/headline/arm/api";
import { JUP, recordedAt } from "./support/addresses";
import { COINGECKO_BASE_PATH, FAKE_ANGLER_KEY, FAKE_COINGECKO_KEY, HOSTS, useDemoEnv, useLiveEnv } from "./support/env";
import {
  type UpstreamHandler,
  FAILURES,
  coingeckoFromFixtures,
  failureNames,
  installUpstreams,
  jsonResponse,
} from "./support/fake-upstream";
import { recordedNews } from "./support/recorded";
import { answerOf, getRequest, loadRoute } from "./support/routes";

const NOW = new Date("2026-12-08T12:00:00.000Z");
const MINUTE_MS = 60_000;
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * MINUTE_MS).toISOString();

const QUERY = { token: JUP, minImportance: "70" };
const BAD_QUERIES: Record<string, string>[] = [
  {},
  { token: "nope", minImportance: "70" },
  { token: JUP, minImportance: "101" },
  { token: JUP, minImportance: "high" },
  { token: JUP, minImportance: "70", since: "yesterday" },
];

function item(id: number, overrides: Record<string, unknown>) {
  return {
    id,
    title: `Jupiter item ${id}`,
    importance_score: 90,
    coins: ["JUP"],
    entities: [{ type: "coin", name: "Jupiter", symbol: "JUP", confidence: 0.95 }],
    published_at: minutesAgo(3),
    ingested_at: minutesAgo(2),
    late: false,
    ...overrides,
  };
}

const angler =
  (items: unknown[]): UpstreamHandler =>
  ({ headers }) =>
    headers.get("authorization") === `Bearer ${FAKE_ANGLER_KEY}` ? jsonResponse({ items }) : jsonResponse({}, 401);

async function arm(query: Record<string, string>) {
  return answerOf(await (await loadRoute("headline/arm")).GET(getRequest("/api/headline/arm", query)));
}

async function replay(query: Record<string, string>) {
  return answerOf(await (await loadRoute("headline/replay")).GET(getRequest("/api/headline/replay", query)));
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("GET /api/headline/arm", () => {
  it("refuses a bad query before it reads anything", async () => {
    useLiveEnv();
    const { calls } = installUpstreams({});
    for (const query of BAD_QUERIES) {
      expect(await arm(query), JSON.stringify(query)).toMatchObject({
        status: 400,
        body: { error: "invalid_query", message: expect.any(String), fields: expect.any(Object) },
      });
    }
    expect(calls).toEqual([]);
  });

  it("is off in demo mode, with a text that points to the replay, and calls no network", async () => {
    useDemoEnv();
    const { calls } = installUpstreams({});
    expect(await arm(QUERY)).toMatchObject({
      status: 409,
      body: { error: "wrong_mode", message: "Polling is off in demo mode. Replay a recorded headline instead." },
    });
    expect(calls).toEqual([]);
  });

  describe("live", () => {
    beforeEach(() => {
      useLiveEnv();
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(NOW);
    });

    const coingecko = () => coingeckoFromFixtures(COINGECKO_BASE_PATH);
    const since = { since: minutesAgo(5), after: minutesAgo(5) };

    it("reads no news on the first poll and answers the server's clock as the cursor", async () => {
      const { calls } = installUpstreams({ [HOSTS.coingecko]: coingecko() });
      const answer = await arm(QUERY);
      expect(armAnswerSchema.parse(answer.body)).toEqual({
        provenance: null,
        cursor: NOW.toISOString(),
        truncated: false,
        items: [],
        recent: [],
      });
      expect(calls.some((call) => call.url.hostname === HOSTS.angler)).toBe(false);
    });

    it("answers only the items that are new, important enough and not late", async () => {
      installUpstreams({
        [HOSTS.coingecko]: coingecko(),
        [HOSTS.angler]: angler([
          item(1, { ingested_at: minutesAgo(2) }),
          item(2, { ingested_at: minutesAgo(2), importance_score: 50 }),
          item(3, { ingested_at: minutesAgo(9), published_at: minutesAgo(10) }),
          item(4, { ingested_at: minutesAgo(1), late: true }),
          item(5, {
            ingested_at: minutesAgo(1),
            entities: [{ type: "coin", name: "Jupiter Lend", symbol: "JUP", confidence: 0.9 }],
          }),
        ]),
      });
      const answer = armAnswerSchema.parse((await arm({ ...QUERY, ...since })).body);
      expect(answer.items.map((entry) => entry.id)).toEqual([1]);
      // The cursor moves to the newest ingest read, a late or unimportant item included, so the next poll starts there.
      expect(answer.cursor).toBe(minutesAgo(1));
      expect(answer.items[0]).toMatchObject({ title: "Jupiter item 1", ingestedAt: minutesAgo(2), late: false });
      // The headlines that did not match come too, newest ingest first, so the page can say why each did not.
      expect(answer.recent.map((entry) => entry.id)).toEqual([4, 2, 1, 3]);
    });

    it.each(failureNames())("answers a fixed text when Coingecko %s on the first poll", async (failure) => {
      installUpstreams({ [HOSTS.coingecko]: FAILURES[failure] });
      const answer = await arm(QUERY);
      expect(answer.text).not.toContain(FAKE_COINGECKO_KEY);
      expect({ status: answer.status, body: answer.body }).toEqual(
        failure === "rate limits" ? rateLimited("Coingecko") : unusable("Coingecko"),
      );
    });

    it.each(failureNames())("answers a fixed text when Angler %s on a later poll", async (failure) => {
      installUpstreams({ [HOSTS.coingecko]: coingecko(), [HOSTS.angler]: FAILURES[failure] });
      const answer = await arm({ ...QUERY, ...since });
      expect(answer.text).not.toContain(FAKE_ANGLER_KEY);
      expect({ status: answer.status, body: answer.body }).toEqual(
        failure === "rate limits" ? rateLimited("Angler") : unusable("Angler"),
      );
    });
  });
});

const rateLimited = (provider: string) => ({
  status: 429,
  body: { error: "rate_limited", message: `${provider} is rate limiting this app. Try again in a minute.` },
});
const unusable = (provider: string) => ({
  status: 503,
  body: { error: "upstream_failed", message: `${provider} did not answer with usable data. Try again in a moment.` },
});

describe("GET /api/headline/replay", () => {
  it("refuses a bad query before it reads anything", async () => {
    useDemoEnv();
    installUpstreams({});
    for (const query of BAD_QUERIES.slice(0, 4)) {
      expect(await replay(query), JSON.stringify(query)).toMatchObject({ status: 400 });
    }
  });

  it("is for demo mode only, and a live server answers 409 without a call", async () => {
    useLiveEnv();
    const { calls } = installUpstreams({});
    expect(await replay(QUERY)).toMatchObject({
      status: 409,
      body: { error: "wrong_mode", message: "A recorded headline can be replayed in demo mode only." },
    });
    expect(calls).toEqual([]);
  });

  describe("demo mode with no key", () => {
    it("answers the newest recorded headline of the token that is not late, with its recorded ingest time", async () => {
      useDemoEnv();
      const { calls } = installUpstreams({});
      const answer = await replay({ ...QUERY, minImportance: "0" });
      expect(answer.status).toBe(200);
      const parsed = armAnswerSchema.parse(answer.body);

      const newest = recordedNews("JUP")
        .filter(
          (entry) => !entry.late && entry.coinEntities.some((coin) => coin.symbol === "JUP" && coin.name === "Jupiter"),
        )
        .sort((a, b) => Date.parse(b.ingestedAt) - Date.parse(a.ingestedAt))[0];
      expect(parsed.provenance).toMatchObject({ readAt: (await recordedAt()).toISOString(), mode: "demo" });
      expect(parsed.items.map((entry) => entry.id)).toEqual([newest?.id]);
      expect(parsed.items[0]?.ingestedAt).toBe(newest?.ingestedAt);
      expect(parsed.cursor).toBe(newest?.ingestedAt);
      expect(calls).toEqual([]);
    });

    it("says what the recording reaches when no headline is important enough", async () => {
      useDemoEnv();
      installUpstreams({});
      const answer = await replay({ ...QUERY, minImportance: "100" });
      expect(answer.status).toBe(404);
      expect(answer.body).toEqual({
        error: "no_news",
        message: expect.stringContaining("Lower the minimum importance."),
      });
    });
  });
});

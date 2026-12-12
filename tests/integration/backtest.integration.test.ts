import Decimal from "decimal.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OHLCV_MAX_LIMIT } from "@/lib/coingecko/ohlcv";
import { HTTP_NOT_FOUND } from "@/lib/http-status";
import { readManifest } from "@/lib/coingecko/manifest";
import { backtestResponseSchema } from "@/lib/headline/api";
import { sampleAddress } from "@/lib/test/solana-samples";
import { headlineRecordedAt, JUP, JUP_BACKTEST_POOL, SOL } from "./support/addresses";
import {
  COINGECKO_BASE_PATH,
  EXAMPLE,
  FAKE_ANGLER_KEY,
  FAKE_COINGECKO_KEY,
  HOSTS,
  useDemoEnv,
  useLiveEnv,
} from "./support/env";
import {
  type UpstreamHandler,
  FAILURES,
  coingeckoFromFixtures,
  failureNames,
  installUpstreams,
  jsonResponse,
} from "./support/fake-upstream";
import { plainMintRpc } from "./support/fake-rpc";
import { recordedCandles, recordedNews } from "./support/recorded";
import { answerOf, getRequest, loadRoute } from "./support/routes";

/** The live path also reads the mint of the token, as a scaled UI amount token would change its prices. */
const installLive = (handlers: Parameters<typeof installUpstreams>[0]) =>
  installUpstreams({ [HOSTS.solanaRpc]: plainMintRpc, ...handlers });

const PATH = "/api/headline/backtest";
const RULE = { token: JUP, minImportance: "70", sizeUsd: "1000", holdingMinutes: "60", maxCostBps: "150" };
const SECONDS_PER_MINUTE = 60;
const MAX_GAP_MINUTES = Number(EXAMPLE["MARKET_PRICE_MAX_GAP_MINUTES"]);

async function backtest(rule: Record<string, string> = RULE) {
  return answerOf(await (await loadRoute("headline/backtest")).GET(getRequest(PATH, rule)));
}

/**
 * One news item placed so the right entry is not the one a wrong clock would give: ingested 30 s into a minute whose
 * next minute has a candle, and published 10 minutes earlier, when the pool also traded.
 */
function pickNewsTimes() {
  const candles = recordedCandles();
  const times = new Set(candles.map((candle) => candle.time));
  const holdSeconds = Number(RULE.holdingMinutes) * SECONDS_PER_MINUTE;
  const firstAtOrAfter = (time: number) => candles.find((candle) => candle.time >= time);
  const middle = candles.slice(Math.floor(candles.length / 3), Math.floor((candles.length * 2) / 3));
  for (const { time } of middle) {
    const entry = time + SECONDS_PER_MINUTE;
    const exit = firstAtOrAfter(entry + holdSeconds);
    const publishedMinuteBefore = time - 10 * SECONDS_PER_MINUTE;
    const entryCandle = candles.find((candle) => candle.time === entry);
    if (
      entryCandle !== undefined &&
      exit !== undefined &&
      exit.time - (entry + holdSeconds) <= MAX_GAP_MINUTES * SECONDS_PER_MINUTE &&
      times.has(time - SECONDS_PER_MINUTE) &&
      (firstAtOrAfter(publishedMinuteBefore)?.time ?? entry) < entry
    ) {
      return {
        ingestedAt: time + 30,
        publishedAt: publishedMinuteBefore,
        entry: entryCandle,
        exit,
      };
    }
  }
  throw new Error("the recorded candles hold no minute to place a news item in");
}

/** Decimal.js rounds to 20 digits by default, the app's math to more: equal up to far below a cent. */
const closeTo = (actual: string, expected: Decimal) => new Decimal(actual).minus(expected).abs().lt("1e-12");

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

function angler(items: unknown[]): UpstreamHandler {
  return ({ headers, url }) =>
    headers.get("authorization") === `Bearer ${FAKE_ANGLER_KEY}` && url.searchParams.get("coin") === "JUP"
      ? jsonResponse({ items })
      : jsonResponse({}, 401);
}

/** Row of Coingecko's `ohlcv_list`: the open and the close are the recorded ones, the tests read only those two. */
const candleRow = ({ time, open, close }: { time: number; open: string; close: string }) => [
  time,
  Number(open),
  Number(close),
  Number(close),
  Number(close),
  0,
];

/**
 * The recorded pool answers any window as Coingecko does: the `limit` newest candles at or before `before_timestamp`,
 * newest first. A test places its news anywhere in the recorded candles, which no recorded window request would match.
 */
function windowedCandles(fixtures: UpstreamHandler): UpstreamHandler {
  return (call) => {
    const { pathname, searchParams } = call.url;
    const before = Number(searchParams.get("before_timestamp"));
    const limit = Number(searchParams.get("limit"));
    if (!pathname.endsWith(`/pools/${JUP_BACKTEST_POOL}/ohlcv/minute`) || !(before > 0) || limit >= OHLCV_MAX_LIMIT) {
      return fixtures(call);
    }
    const rows = recordedCandles()
      .filter((candle) => candle.time <= before)
      .slice(-limit)
      .reverse()
      .map(candleRow);
    return jsonResponse({ data: { attributes: { ohlcv_list: rows } } });
  };
}

function newsItem(times: { ingestedAt: number; publishedAt: number }) {
  return {
    id: 4242,
    title: "Jupiter lists a new product",
    url: "https://news.example.test/jupiter",
    importance_score: 90,
    coins: ["JUP"],
    entities: [{ type: "coin", name: "Jupiter", symbol: "JUP", confidence: 0.95 }],
    published_at: iso(times.publishedAt),
    ingested_at: iso(times.ingestedAt),
    late: false,
  };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("GET /api/headline/backtest", () => {
  it.each([
    ["no token", { ...RULE, token: "" }],
    ["a token that is not an address", { ...RULE, token: "nope" }],
    ["an importance that is not a number", { ...RULE, minImportance: "high" }],
    ["an importance above 100", { ...RULE, minImportance: "101" }],
    ["a size that is not a number", { ...RULE, sizeUsd: "lots" }],
  ])("refuses a rule with %s before it reads any data", async (_name, rule) => {
    useLiveEnv();
    const { calls } = installUpstreams({});
    const answer = await backtest(rule);
    expect(answer.status).toBe(400);
    expect(answer.body).toEqual({ error: expect.stringMatching(/^The rule is not valid: /) });
    expect(calls).toEqual([]);
  });

  describe("demo mode with no key", () => {
    const EVERY_ITEM = { ...RULE, minImportance: EXAMPLE["HEADLINE_DEFAULT_MIN_IMPORTANCE"] ?? "" };

    it("shows every trade with its article and its candles, all from the recording", async () => {
      useDemoEnv();
      const { calls } = installUpstreams({});
      const answer = await backtest(EVERY_ITEM);
      expect(answer.status).toBe(200);
      const response = backtestResponseSchema.parse(answer.body);
      expect(response).toMatchObject({
        provenance: { readAt: (await headlineRecordedAt()).toISOString(), mode: "demo" },
        newsProvenance: {
          source: "news /v1/news",
          readAt: (await headlineRecordedAt()).toISOString(),
          mode: "demo",
        },
        token: { symbol: "JUP", coinName: "Jupiter" },
        pool: { address: JUP_BACKTEST_POOL },
        news: { unavailable: null },
      });
      expect(calls).toEqual([]);

      const { trades, totals } = response.result;
      expect(trades.length).toBeGreaterThan(0);
      expect(totals.belowImportance).toBe(0);
      expect(response.news.askedMinImportance).toBe(Number(EVERY_ITEM.minImportance));
      expect(response.candles.windows.read).toBe(response.candles.windows.planned);
      expect(response.minTrades).toBe(Number(EXAMPLE["HEADLINE_MIN_TRADES"]));
      expect(totals.taken + totals.blockedByCost + totals.noPrice + totals.skippedLate + totals.skippedOverlap).toBe(
        trades.length,
      );
      const candles = recordedCandles();
      const recordedIds = new Set(recordedNews("JUP", "backtest").map((item) => String(item.id)));
      for (const trade of trades) {
        expect(recordedIds.has(trade.newsId), `trade of item ${trade.newsId}`).toBe(true);
        const article = response.articles[trade.newsId];
        expect(Math.ceil(Date.parse(article?.ingestedAt ?? "") / 1000)).toBe(trade.ingestedAt);
        if (!("entry" in trade) || trade.entry === null) continue;
        const first = candles.find((candle) => candle.time >= trade.ingestedAt);
        expect(trade.entry.candleTime).toBe(first?.time);
        expect(new Decimal(trade.entry.price).eq(first?.close ?? "NaN")).toBe(true);
      }
    });

    it("gives the native token a sample of trades at the importance its news was recorded for", async (context) => {
      useDemoEnv();
      installUpstreams({});
      const manifest = await readManifest();
      const entry = manifest.headline.find(({ mint }) => mint === SOL);
      const floor = String(entry?.minImportance);
      const answer = await backtest({ ...RULE, token: SOL, minImportance: floor });
      // SOL was recorded on the pool the backtest used to pick (WBTC / SOL, SOL as its quote side). Its main pool is
      // SOL / USDC now, which the demo has no candles for until `pnpm fixtures:record --headline-only` runs again: the
      // demo says so with a 404, and this test runs again by itself once that is recorded.
      if (answer.status === HTTP_NOT_FOUND) return context.skip();
      const response = backtestResponseSchema.parse(answer.body);
      expect(response.news.unavailable).toBeNull();
      expect(response.candles.windows.read).toBe(response.candles.windows.planned);
      expect(response.result.totals.taken).toBeGreaterThanOrEqual(30);
    });

    it("says a rule below the recorded importance has no recorded news, and calls nothing", async () => {
      useDemoEnv();
      const { calls } = installUpstreams({});
      const below = String(Number(EVERY_ITEM.minImportance) - 1);
      const response = backtestResponseSchema.parse((await backtest({ ...RULE, minImportance: below })).body);
      expect(response.news.unavailable).toContain(`importance ${EVERY_ITEM.minImportance} and above`);
      expect(response.result.trades).toEqual([]);
      expect(calls).toEqual([]);
    });

    it("says a token has no recorded data, with a 404", async () => {
      useDemoEnv();
      installUpstreams({});
      const answer = await backtest({ ...RULE, token: sampleAddress(900) });
      expect(answer.status).toBe(404);
      expect(answer.body).toEqual({ error: expect.any(String) });
    });
  });

  describe("live, with Coingecko answering from the fixtures", () => {
    beforeEach(async () => {
      useLiveEnv();
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(await headlineRecordedAt());
    });

    const coingecko = () => windowedCandles(coingeckoFromFixtures(COINGECKO_BASE_PATH));

    it("enters at the first candle after the news was ingested and exits after the holding time", async () => {
      const times = pickNewsTimes();
      installLive({ [HOSTS.coingecko]: coingecko(), [HOSTS.angler]: angler([newsItem(times)]) });
      const { status, body } = await backtest();

      expect(status).toBe(200);
      const response = backtestResponseSchema.parse(body);
      const [trade] = response.result.trades;
      if (trade?.status !== "taken") throw new Error(`expected a taken trade, got ${trade?.status}`);
      expect(response.result.trades).toHaveLength(1);
      expect(trade).toMatchObject({ newsId: "4242", ingestedAt: times.ingestedAt });
      expect(trade.entry.candleTime).toBe(times.entry.time);
      expect(new Decimal(trade.entry.price).eq(times.entry.close)).toBe(true);
      expect(trade.exit.candleTime).toBe(times.exit.time);
      expect(new Decimal(trade.exit.price).eq(times.exit.close)).toBe(true);

      const gross = new Decimal(times.exit.close).div(times.entry.close).minus(1);
      expect(closeTo(trade.grossReturn, gross)).toBe(true);
      expect(closeTo(trade.netUsd, new Decimal(trade.grossUsd).minus(trade.realisedCost.totalUsd))).toBe(true);
      expect(response.result.totals).toMatchObject({ taken: 1, blockedByCost: 0, netPnlUsd: trade.netUsd });
      expect(response.articles).toEqual({
        "4242": {
          title: "Jupiter lists a new product",
          coins: ["JUP"],
          url: "https://news.example.test/jupiter",
          publishedAt: iso(times.publishedAt),
          ingestedAt: iso(times.ingestedAt),
          importanceScore: 90,
        },
      });
    });

    it("says the figures were read when Coingecko sent them, the pool liquidity at its own answer's time and the rest at the oldest", async () => {
      // An HTTP Date has whole seconds.
      const secondsBefore = async (seconds: number) =>
        new Date(Math.floor(((await headlineRecordedAt()).getTime() - seconds * 1000) / 1000) * 1000);
      const sentAt = await secondsBefore(50);
      const poolsSentAt = await secondsBefore(10);
      const fromFixtures = coingecko();
      installLive({
        [HOSTS.coingecko]: async (call) => {
          const answer = await fromFixtures(call);
          const sent = call.url.pathname.endsWith(`/tokens/${JUP}/pools`) ? poolsSentAt : sentAt;
          return new Response(answer.body, {
            status: answer.status,
            headers: { "content-type": "application/json", date: sent.toUTCString() },
          });
        },
        [HOSTS.angler]: angler([newsItem(pickNewsTimes())]),
      });
      const response = backtestResponseSchema.parse((await backtest()).body);
      expect(response.provenance).toMatchObject({ mode: "live", readAt: sentAt.toISOString(), cacheSeconds: 60 });
      expect(response.poolProvenance).toMatchObject({ mode: "live", readAt: poolsSentAt.toISOString() });
      // Angler is not cached: its news was read now.
      expect(response.newsProvenance).toMatchObject({
        mode: "live",
        readAt: (await headlineRecordedAt()).toISOString(),
      });
    });

    it("blocks the trade, and counts it in no total, when the expected cost is above the limit", async () => {
      const times = pickNewsTimes();
      installLive({ [HOSTS.coingecko]: coingecko(), [HOSTS.angler]: angler([newsItem(times)]) });
      const { result } = backtestResponseSchema.parse((await backtest({ ...RULE, maxCostBps: "1" })).body);
      expect(result.trades[0]).toMatchObject({ status: "blocked_by_cost" });
      expect(result.totals).toMatchObject({ taken: 0, blockedByCost: 1, netPnlUsd: "0", costUsd: "0" });
    });

    it("reads one candle window per headline within the call budget, keeps the newest, and says how many it left out", async () => {
      const times = pickNewsTimes();
      const days = [0, 3, 6, 9, 12].map((day) => day * 24 * 3600);
      const items = days.map((offset, index) => ({
        ...newsItem({ ingestedAt: times.ingestedAt - offset, publishedAt: times.publishedAt - offset }),
        id: 4000 + index,
      }));
      useLiveEnv({ HEADLINE_MAX_COINGECKO_CALLS: "2" });
      const { calls } = installLive({ [HOSTS.coingecko]: coingecko(), [HOSTS.angler]: angler(items) });
      const response = backtestResponseSchema.parse((await backtest()).body);

      const windowCalls = calls.filter(({ url }) => url.pathname.endsWith(`/pools/${JUP_BACKTEST_POOL}/ohlcv/minute`));
      expect(windowCalls).toHaveLength(2);
      expect(response.candles.windows).toEqual({ planned: 5, read: 2 });
      expect(response.news.askedMinImportance).toBe(Number(RULE.minImportance));
      const angler70 = calls.find(({ url }) => url.hostname === HOSTS.angler);
      expect(angler70?.url.searchParams.get("min_importance")).toBe(RULE.minImportance);
    });

    it("hands the page the fewest trades it needs to show a result, with the count that fell short", async () => {
      const times = pickNewsTimes();
      installLive({ [HOSTS.coingecko]: coingecko(), [HOSTS.angler]: angler([newsItem(times)]) });
      const response = backtestResponseSchema.parse((await backtest()).body);
      expect(response.minTrades).toBe(Number(EXAMPLE["HEADLINE_MIN_TRADES"]));
      expect(response.result.totals.taken).toBeLessThan(response.minTrades);
    });

    it("runs on no news, and says why, when there is no Angler key", async () => {
      vi.stubEnv("ANGLER_API_KEY", "");
      installLive({ [HOSTS.coingecko]: coingecko() });
      const { status, body } = await backtest();
      expect(status).toBe(200);
      expect(body).toMatchObject({
        news: { unavailable: expect.stringContaining("ANGLER_API_KEY") },
        result: { trades: [] },
      });
    });

    it("answers 200 when one upstream call times out and the second try is answered", async () => {
      let timedOut = false;
      installLive({
        [HOSTS.coingecko]: (call) => {
          if (timedOut) return coingecko()(call);
          timedOut = true;
          return FAILURES["times out"]();
        },
        [HOSTS.angler]: angler([]),
      });
      const { status, body } = await backtest();
      expect({ status, timedOut }).toEqual({ status: 200, timedOut: true });
      expect(backtestResponseSchema.safeParse(body).success).toBe(true);
    });

    describe.each([
      { upstream: "Coingecko", other: "angler" },
      { upstream: "Angler", other: "coingecko" },
    ] as const)("when $upstream fails", ({ upstream, other }) => {
      const handlers = (failing: UpstreamHandler) => ({
        [HOSTS.coingecko]: other === "coingecko" ? coingecko() : failing,
        [HOSTS.angler]: other === "angler" ? angler([]) : failing,
        [HOSTS.solanaRpc]: plainMintRpc,
      });

      it.each(failureNames())("answers a fixed text when it %s, without its key", async (failure) => {
        installUpstreams(handlers(FAILURES[failure]));
        const answer = await backtest();
        const rateLimited = failure === "rate limits";
        expect({ status: answer.status, body: answer.body }).toEqual({
          status: rateLimited ? 429 : 503,
          body: {
            error: rateLimited
              ? `${upstream} is rate limiting this app. Try again in a minute.`
              : `${upstream} did not answer with usable data. Try again in a moment.`,
          },
        });
        expect(answer.text).not.toContain(FAKE_COINGECKO_KEY);
        expect(answer.text).not.toContain(FAKE_ANGLER_KEY);
      });
    });
  });
});

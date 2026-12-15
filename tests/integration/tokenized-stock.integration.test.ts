import { USDC } from "@/lib/solana/tokens";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { backtestResponseSchema } from "@/lib/headline/schema/api";
import { guardInputsSchema } from "@/lib/headline/arm/api";
import { runGuard } from "@/lib/headline/arm/trigger/guard";
import { stockNotice } from "@/lib/headline/view/backtest/news/stock-notice";
import { emptyNotices } from "@/lib/headline/view/backtest/news/empty-state";
import { headlineRecordedAt, JUP } from "./support/addresses";
import { sampleAddress } from "@/tests/support/solana-samples";
import { COINGECKO_BASE_PATH, FAKE_ANGLER_KEY, HOSTS, useDemoEnv, useLiveEnv } from "./support/env";
import { plainMintRpc } from "./support/fake-rpc";
import { sizedQuoting } from "./support/swap";
import { type UpstreamHandler, coingeckoFromFixtures, installUpstreams, jsonResponse } from "./support/fake-upstream";
import { recordedCandles } from "./support/recorded";
import { answerOf, getRequest, loadRoute } from "./support/routes";
import { windowedCandles } from "./support/windowed-candles";

/**
 * The recorded JUP pool and candles stand in for the pool of a tokenized stock: the mint is configured as the NVIDIA
 * stock token for these tests, so everything but the news is the recorded data. Demo mode records no stock news, and
 * the news here is injected through the fake Angler, which is the live path.
 */
const STOCK = `${JUP}:NVDA:Nvidia`;
const RULE = { token: JUP, minImportance: "50", sizeUsd: "1000", holdingMinutes: "60", maxCostBps: "150" };
const THIN_RESERVE_USD = "30000";
const SECONDS_PER_MINUTE = 60;

const equity = (symbol: string, confidence = 0.95) => ({ type: "equity", name: "NVIDIA", symbol, confidence });
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

function item(id: number, ingestedAt: number, entities: unknown[]) {
  return {
    id,
    title: `Nvidia headline ${id}`,
    importance_score: 80,
    entities,
    published_at: iso(ingestedAt - 5 * SECONDS_PER_MINUTE),
    ingested_at: iso(ingestedAt),
    late: false,
  };
}

/** Angler as `GET /v1/news?q=Nvidia` answers it: the text search, never a coin filter. */
function angler(items: unknown[]): UpstreamHandler {
  return ({ headers, url }) =>
    headers.get("authorization") === `Bearer ${FAKE_ANGLER_KEY}` &&
    url.searchParams.get("q") === "Nvidia" &&
    !url.searchParams.has("coin")
      ? jsonResponse({ items })
      : jsonResponse({}, 401);
}

/** The pools of a tokenized stock are thin: every pool of the recording answers a small reserve. */
function thinPools(fixtures: UpstreamHandler): UpstreamHandler {
  return async (call) => {
    const answer = await fixtures(call);
    if (!call.url.pathname.endsWith(`/tokens/${JUP}/pools`)) return answer;
    const body: { data: { attributes: Record<string, unknown> }[] } = JSON.parse(await answer.text());
    for (const pool of body.data) pool.attributes["reserve_in_usd"] = THIN_RESERVE_USD;
    return jsonResponse(body);
  };
}

async function backtest(rule: Record<string, string> = RULE) {
  return answerOf(await (await loadRoute("headline/backtest")).GET(getRequest("/api/headline/backtest", rule)));
}

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(await headlineRecordedAt());
});

describe("a tokenized stock on the headline routes", () => {
  const inside = () => {
    const candles = recordedCandles();
    const candle = candles[Math.floor(candles.length / 2)];
    if (candle === undefined) throw new Error("the recording holds no candle");
    return candle.time + 30;
  };

  describe("live", () => {
    const coingecko = () => thinPools(windowedCandles(coingeckoFromFixtures(COINGECKO_BASE_PATH)));
    const install = (news: unknown[]) =>
      installUpstreams({
        [HOSTS.solanaRpc]: plainMintRpc,
        // A thin stock route: $1,000 either way gets a rate 2% worse than $1.
        [HOSTS.jupiter]: sizedQuoting("100", "0.02", "100000000", USDC.mint),
        [HOSTS.coingecko]: coingecko(),
        [HOSTS.angler]: angler(news),
      });

    beforeEach(() => useLiveEnv({ TOKENIZED_STOCKS: STOCK }));

    it("runs the rule on the headlines tagged with the company's ticker, counts every one, and labels the result Experimental", async () => {
      const at = inside();
      const { calls } = install([
        item(1, at, [equity("NVDA")]),
        item(2, at + 10 * SECONDS_PER_MINUTE, [equity("AMD")]),
        item(3, at + 20 * SECONDS_PER_MINUTE, []),
        item(4, at + 30 * SECONDS_PER_MINUTE, [equity("NVDA", 0.3)]),
      ]);
      const answer = await backtest();
      expect(answer.status).toBe(200);
      const response = backtestResponseSchema.parse(answer.body);

      expect(response.token.stock).toEqual({ ticker: "NVDA", company: "Nvidia" });
      expect(response.news).toMatchObject({
        fetched: 4,
        named: 2,
        matched: 1,
        unavailable: null,
        minCoinConfidence: 0.8,
      });
      expect(response.result.trades.map((trade) => trade.newsId)).toEqual(["1"]);
      expect(response.result.totals.newsItems).toBe(1);

      const notice = stockNotice(response);
      expect(notice?.label).toBe("Experimental");
      expect(notice?.lines.join(" ")).toContain("1 headline");
      const news = calls.find(({ url }) => url.hostname === HOSTS.angler);
      expect(news?.url.searchParams.get("min_importance")).toBe(RULE.minImportance);
      expect(calls.some(({ url }) => url.pathname.includes("/coins/"))).toBe(false);
    });

    it("blocks the trade at the cost guard on a thin pool, and the guard of a replay gives the same verdict with its reasons", async () => {
      const at = inside();
      install([item(1, at, [equity("NVDA")])]);
      const response = backtestResponseSchema.parse((await backtest()).body);
      const [trade] = response.result.trades;
      expect(trade?.status).toBe("blocked_by_cost");
      expect(response.result.totals).toMatchObject({ taken: 0, blockedByCost: 1 });
      expect(stockNotice(response)?.lines.at(-1)).toMatch(/^1 of them \(100%\) were blocked by the cost limit/);

      const guard = await answerOf(
        await (await loadRoute("headline/guard")).GET(getRequest("/api/headline/guard", { token: JUP })),
      );
      const inputs = guardInputsSchema.parse(guard.body);
      const verdict = runGuard({
        rule: response.result.rule,
        measured: null,
        pool: inputs.pool && { address: inputs.pool.address, liquidityUsd: inputs.pool.reserveInUsd },
        networkFeeLamports: inputs.networkFeeLamports,
        solPriceUsd: inputs.solPriceUsd,
        thinShare: inputs.thinLiquidityTradeShare,
        edge: response.result.edge,
        quotePriceImpact: null,
        payPriceUsd: inputs.payPriceUsd,
        allowMissingPrices: true,
      });
      expect(verdict.allowed).toBe(false);
      expect(verdict.reasons.map(({ kind }) => kind)).toEqual(
        expect.arrayContaining(["cost_above_limit", "thin_liquidity"]),
      );
    });

    it("says the equity tags are missing when Angler answers headlines about the company and none carries a tag", async () => {
      install([item(1, inside(), []), item(2, inside() + 600, [])]);
      const response = backtestResponseSchema.parse((await backtest()).body);
      expect(response.news.unavailable).toContain("2 headlines that mention Nvidia");
      expect(emptyNotices(response)[0]).toContain("hide equity entities");
      expect(response.result.trades).toEqual([]);
    });
  });

  describe("demo mode", () => {
    it("says its news is read in live mode only, with a 404 and no call", async () => {
      const mint = sampleAddress(901);
      useDemoEnv({ TOKENIZED_STOCKS: `${mint}:NVDA:Nvidia` });
      const { calls } = installUpstreams({});
      const answer = await backtest({ ...RULE, token: mint });
      expect(answer.status).toBe(404);
      expect(answer.body).toEqual({ error: "no_news", message: expect.stringContaining("live mode only") });
      expect(calls).toEqual([]);
    });
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

import { backtestResponseSchema } from "@/lib/headline/schema/api";
import { sizeToBaseUnits } from "@/lib/headline/arm/trigger/size";
import { Money } from "@/lib/shared/money";
import { headlineRecordedAt, JUP, USDC } from "./support/addresses";
import { COINGECKO_BASE_PATH, HOSTS, useDemoEnv, useLiveEnv } from "./support/env";
import { plainMintRpc } from "./support/fake-rpc";
import { coingeckoFromFixtures, installUpstreams, jsonResponse, type UpstreamHandler } from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";
import { JUPITER_FAILURES, sizedQuoting } from "./support/swap";
import { windowedCandles } from "./support/windowed-candles";

const RULE = { token: JUP, minImportance: "70", sizeUsd: "1000", holdingMinutes: "60", maxCostBps: "150" };

async function backtest(rule: Record<string, string> = RULE) {
  const route = await loadRoute("headline/backtest");
  return answerOf(await route.GET(getRequest("/api/headline/backtest", rule)));
}

function installLive(jupiter: UpstreamHandler) {
  return installUpstreams({
    [HOSTS.coingecko]: windowedCandles(coingeckoFromFixtures(COINGECKO_BASE_PATH)),
    [HOSTS.angler]: () => jsonResponse({ items: [] }),
    [HOSTS.solanaRpc]: plainMintRpc,
    [HOSTS.jupiter]: jupiter,
  });
}

describe("the backtest's check against a live Jupiter quote", () => {
  beforeEach(async () => {
    useLiveEnv();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(await headlineRecordedAt());
  });

  it.each([
    { side: "buy", mints: [USDC, JUP] },
    { side: "sell", mints: [JUP, USDC] },
  ])(
    "quotes one $side swap at the rule's size, priced in the backtest's pool, and holds it against the estimate of one swap",
    async ({ side, mints }) => {
      // A $1,000 swap either way gets a rate 0.1% worse than a $1 one.
      const { calls } = installLive(sizedQuoting("5.126", "0.001", "100000000", USDC));
      const { status, body } = await backtest({ ...RULE, side });
      expect(status).toBe(200);
      const response = backtestResponseSchema.parse(body);
      const { quoteCheck } = response;
      const { quote } = quoteCheck;
      if (quote.status !== "read") throw new Error(`quote not read: ${quote.reason}`);

      const asked = calls.filter(({ url }) => url.hostname === HOSTS.jupiter);
      // The entry at size, then its reference, the exit at size (selling what the entry bought) and the exit's reference.
      expect(asked).toHaveLength(4);
      const params = asked[0]?.url.searchParams;
      expect([params?.get("inputMint"), params?.get("outputMint")]).toEqual(mints);
      expect(params?.get("amount")).toBe(sizeToBaseUnits(RULE.sizeUsd, quote.input.priceUsd, quote.input.decimals));
      const exits = asked.slice(1).filter(({ url }) => url.searchParams.get("inputMint") === mints[1]);
      expect(exits.map(({ url }) => url.searchParams.get("amount"))).toContain(quote.outAmount);
      const sized = quote.sized;
      if (sized === null) throw new Error("the sized quotes were not read");
      expect(new Money(sized.entry.costBps).minus(10).abs().lt("0.05")).toBe(true);
      expect(new Money(sized.exit.costBps).minus(10).abs().lt("0.05")).toBe(true);

      expect(quote.pricePool.address).toBe(response.pool.address);
      // The edge and the study pay each swap's measured cost with the fee, not the pool model's cost.
      // One cost: the answer carries no pool model and no price-based cost next to the measured one.
      expect(quote.cost.method).toBe("sized_quotes");
      expect(quoteCheck.estimatePerLegBps).toBeNull();
      expect(quote.oneWay).toBeNull();
      const roundTrip = new Money(quote.cost.entryBps).plus(quote.cost.exitBps);
      expect(roundTrip.minus(quote.cost.roundTripBps).abs().lt("0.000001")).toBe(true);
      expect(new Money(response.result.edge.costBps).minus(roundTrip).abs().lt("0.01")).toBe(true);
      expect(response.study.roundTripBps).toBe(response.result.edge.costBps);
      expect(quote.quoteProvenance).toMatchObject({ source: "swap API /quote", mode: "live", cacheSeconds: null });
      expect(quote.pricesProvenance).toMatchObject({ mode: "live" });
    },
  );

  it.each(JUPITER_FAILURES.map((failure) => [failure.name, failure] as const))(
    "says the quote was not read and why when Jupiter %s, and still answers the backtest",
    async (_name, failure) => {
      installLive(failure.handler);
      const { status, body } = await backtest();
      expect(status).toBe(200);
      expect(backtestResponseSchema.parse(body).quoteCheck.quote).toEqual({
        status: "not_read",
        reason: `Jupiter gave no quote: ${failure.message}`,
      });
    },
  );

  it("reads no quote in demo mode, where the prices are a recording, and says so", async () => {
    useDemoEnv();
    const { calls } = installUpstreams({});
    const body = (await backtest({ ...RULE, minImportance: "0" })).body;
    const { quote } = backtestResponseSchema.parse(body).quoteCheck;
    expect(quote).toEqual({ status: "not_read", reason: expect.stringContaining("Demo mode reads no live quote") });
    expect(calls).toEqual([]);
  });
});

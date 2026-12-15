import { beforeEach, describe, expect, it, vi } from "vitest";
import { readManifest } from "@/lib/coingecko/recording/manifest";
import { walletReportSchema } from "@/lib/report/schema/report-schema";
import { NOW, route, WALLET } from "@/tests/support/report-stub";
import { reportEnv } from "@/tests/support/report-env";
import { sampleAddress } from "@/tests/support/solana-samples";
import { FAKE_COINGECKO_KEY, useDemoEnv } from "./support/env";
import {
  type UpstreamHandler,
  type UpstreamCall,
  FAILURES,
  failureNames,
  installUpstreams,
  jsonResponse,
} from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";

const hosts = {
  coingecko: new URL(reportEnv.COINGECKO_PRO_BASE_URL).hostname,
  angler: new URL(reportEnv.ANGLER_API_BASE_URL).hostname,
  rpc: new URL(reportEnv.SOLANA_RPC_URL).hostname,
};
const RPC_SECRET = "SECRET";

async function report(wallet: string) {
  const { GET } = await loadRoute("report/[wallet]");
  return answerOf(await GET(getRequest(`/api/report/${wallet}`), { params: Promise.resolve({ wallet }) }));
}

/** The recorded market of the report tests: a wallet with 5 trades on 3 pools, priced against minute candles. */
const market: UpstreamHandler = ({ url, body }: UpstreamCall) => jsonResponse(route(url, { body }));

const failingWalletTrades =
  (failure: UpstreamHandler): UpstreamHandler =>
  (call) =>
    call.url.pathname.endsWith("/trades") ? failure(call) : market(call);

function useReportEnv(): void {
  for (const [key, value] of Object.entries({ ...reportEnv, COINGECKO_API_KEY: FAKE_COINGECKO_KEY })) {
    vi.stubEnv(key, value);
  }
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("GET /api/report/[wallet]", () => {
  it.each(["not-a-wallet", "0", "1".repeat(60), "../../etc"])(
    "refuses the wallet %j before it calls anything",
    async (wallet) => {
      useReportEnv();
      const { calls } = installUpstreams({});
      const answer = await report(wallet);
      expect(answer).toMatchObject({ status: 400, body: { error: "invalid_wallet" } });
      expect(calls).toEqual([]);
    },
  );

  it("shows the recorded wallet's swaps, priced and totalled, with no key and no network", async () => {
    useDemoEnv();
    const { calls } = installUpstreams({});
    const { wallet } = await readManifest();
    expect(wallet).not.toBeNull();
    const answer = await report(wallet?.address ?? "");
    expect(answer.status).toBe(200);
    const parsed = walletReportSchema.parse(answer.body);
    expect(parsed).toMatchObject({ wallet: wallet?.address, mode: "demo", counts: { swaps: wallet?.swaps } });
    expect(parsed.rows.length).toBeGreaterThan(0);
    expect(parsed.totals.overall.swaps).toBeGreaterThan(0);
    // The recorded transactions carry their signatures: every priced fee is its base plus its priority fee.
    const fees = parsed.rows.flatMap((row) =>
      "networkFee" in row && row.networkFee.status === "priced" ? [row.networkFee] : [],
    );
    expect(fees.length).toBeGreaterThan(0);
    for (const { lamports, parts } of fees) {
      expect(BigInt(parts?.baseLamports ?? "-1") + BigInt(parts?.priorityLamports ?? "-1")).toBe(BigInt(lamports));
    }
    expect(parsed.totals.networkFeeParts?.unsplit).toBe("0");
    for (const provenance of Object.values(parsed.provenance)) {
      expect(provenance).toMatchObject({ mode: "demo", readAt: (await readManifest()).recordedAt, cacheSeconds: null });
    }
    expect(parsed.dataAsOf).toBe(parsed.provenance.coingecko.readAt);
    expect(calls).toEqual([]);
  });

  it("says demo mode has no recorded swaps for a wallet, and calls no network", async () => {
    useDemoEnv();
    const { calls } = installUpstreams({});
    expect(await report(sampleAddress(700))).toMatchObject({ status: 404, body: { error: "no_demo_data" } });
    expect(calls).toEqual([]);
  });

  describe("live", () => {
    beforeEach(useReportEnv);

    it("counts a report that is built against the limit and not one that the cache serves", async () => {
      vi.stubEnv("RATE_LIMIT_REPORT", "2");
      installUpstreams({ [hosts.coingecko]: market, [hosts.angler]: market, [hosts.rpc]: market });
      const { GET } = await loadRoute("report/[wallet]");
      const read = async (wallet: string) => {
        const response = await GET(getRequest(`/api/report/${wallet}`), { params: Promise.resolve({ wallet }) });
        return { status: response.status, retryAfter: response.headers.get("retry-after") };
      };
      const cached = [await read(WALLET), await read(WALLET), await read(WALLET), await read(WALLET)];
      expect(cached.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
      // The wallets below have no trades in the stub, so each is a build that the limit counts: the first one makes the
      // second count of two, the next one is over.
      const builds = [await read(sampleAddress(801)), await read(sampleAddress(802))];
      expect(builds[0]?.status).not.toBe(429);
      expect(builds[1]).toMatchObject({ status: 429, retryAfter: expect.stringMatching(/^\d+$/) });
    });

    it("caps the builds of all clients together", async () => {
      vi.stubEnv("RATE_LIMIT_REPORT_BUILDS_GLOBAL", "1");
      installUpstreams({ [hosts.coingecko]: market, [hosts.angler]: market, [hosts.rpc]: market });
      const { GET } = await loadRoute("report/[wallet]");
      const read = async (wallet: string, client: string) => {
        const headers = { "x-forwarded-for": client };
        const response = await GET(getRequest(`/api/report/${wallet}`, {}, headers), {
          params: Promise.resolve({ wallet }),
        });
        return { status: response.status, retryAfter: response.headers.get("retry-after") };
      };
      expect((await read(WALLET, "203.0.113.1")).status).toBe(200);
      expect(await read(sampleAddress(801), "203.0.113.2")).toMatchObject({
        status: 429,
        retryAfter: expect.stringMatching(/^\d+$/),
      });
      expect((await read(WALLET, "203.0.113.3")).status).toBe(200);
    });

    it("answers 200 when one Coingecko call times out and the second try is answered", async () => {
      let timedOut = false;
      const installed = installUpstreams({
        [hosts.coingecko]: (call) => {
          if (timedOut || !call.url.pathname.endsWith("/trades")) return market(call);
          timedOut = true;
          return FAILURES["times out"]();
        },
        [hosts.angler]: market,
        [hosts.rpc]: market,
      });
      const { calls } = installed;
      const answer = await report(WALLET);
      expect(answer).toMatchObject({ status: 200 });
      expect(timedOut).toBe(true);
      // Both tries spend one budget: the report counts the call that timed out and the calls of the second try.
      const sent = calls.filter((call) => call.url.hostname === hosts.coingecko).length;
      expect(walletReportSchema.parse(answer.body).counts.coingeckoCalls).toBe(sent);
    });

    it("prices each swap against its minute candle and adds the costs up", async () => {
      installUpstreams({ [hosts.coingecko]: market, [hosts.angler]: market, [hosts.rpc]: market });
      const answer = await report(WALLET);
      expect(answer.status).toBe(200);
      const parsed = walletReportSchema.parse(answer.body);
      expect(parsed).toMatchObject({
        wallet: WALLET,
        mode: "live",
        counts: { tradesRead: 5, swaps: 4, truncated: false },
        totals: { excludedAnomalous: 1, swapsWithoutMarketPrice: 1, overall: { swaps: 3, totalCost: "9.00225" } },
      });
      expect(parsed.rows.map((row) => row.status)).toEqual(["priced", "priced", "priced", "no_market_price"]);
    });

    it("says the Coingecko figures were read between the oldest and the newest answer (the trades), and the RPC and the news when the report was built", async () => {
      const oldest = new Date(NOW.getTime() - 50_000);
      const newer = new Date(NOW.getTime() - 5_000);
      const sentBy = (call: UpstreamCall) => (call.url.pathname.endsWith("/trades") ? newer : oldest);
      installUpstreams({
        [hosts.coingecko]: async (call) => {
          const answer = await market(call);
          return new Response(answer.body, {
            status: answer.status,
            headers: { "content-type": "application/json", date: sentBy(call).toUTCString() },
          });
        },
        [hosts.angler]: market,
        [hosts.rpc]: market,
      });
      const { provenance, dataAsOf } = walletReportSchema.parse((await report(WALLET)).body);
      expect(provenance.coingecko).toMatchObject({
        mode: "live",
        readAt: oldest.toISOString(),
        newestReadAt: newer.toISOString(),
        cacheSeconds: 60,
      });
      expect(dataAsOf).toBe(newer.toISOString());
      expect(provenance.solana).toMatchObject({ mode: "live", readAt: NOW.toISOString(), cacheSeconds: 86_400 });
      expect(provenance.angler).toMatchObject({ mode: "live", readAt: NOW.toISOString(), cacheSeconds: null });
    });

    it("says the fees were read when the RPC answered, not when the fee cache served them", async () => {
      installUpstreams({ [hosts.coingecko]: market, [hosts.angler]: market, [hosts.rpc]: market });
      const { GET } = await loadRoute("report/[wallet]");
      const read = async () =>
        walletReportSchema.parse(
          (
            await answerOf(
              await GET(getRequest(`/api/report/${WALLET}`), { params: Promise.resolve({ wallet: WALLET }) }),
            )
          ).body,
        );
      await read();
      // The report cache has expired, the fee cache has not: the fees are served from it.
      const later = new Date(NOW.getTime() + 5 * 60_000);
      vi.setSystemTime(later);
      const { provenance } = await read();
      expect(provenance.solana).toMatchObject({ readAt: NOW.toISOString(), mode: "live" });
      expect(provenance.angler.readAt).toBe(later.toISOString());
    });

    it("lists the swaps of a token whose mint the RPC did not serve as unpriced, out of the totals, and prices them on the next load", async () => {
      let limited = true;
      installUpstreams({
        [hosts.coingecko]: market,
        [hosts.angler]: market,
        [hosts.rpc]: (call) =>
          limited && call.body?.includes("getAccountInfo") ? jsonResponse({}, 429) : market(call),
      });
      const first = walletReportSchema.parse((await report(WALLET)).body);
      expect(first.totals).toMatchObject({ swapsMultiplierNotRead: 3, mintsMultiplierNotRead: 2 });
      expect(first.rows.map((row) => row.status)).toEqual([
        "multiplier_not_read",
        "priced",
        "multiplier_not_read",
        "multiplier_not_read",
      ]);
      expect(first.totals.overall.swaps).toBe(1);

      limited = false;
      const second = walletReportSchema.parse((await report(WALLET)).body);
      expect(second.totals).toMatchObject({ swapsMultiplierNotRead: 0, overall: { swaps: 3 } });
    });

    it.each(failureNames())(
      "answers a fixed text when Coingecko %s, without the wallet or any key",
      async (failure) => {
        installUpstreams({
          [hosts.coingecko]: failingWalletTrades(FAILURES[failure]),
          [hosts.angler]: market,
          [hosts.rpc]: market,
        });
        const answer = await report(WALLET);
        const rateLimited = failure === "rate limits";
        expect({ status: answer.status, error: (answer.body as { error: string }).error }).toEqual({
          status: rateLimited ? 429 : 503,
          error: rateLimited ? "rate_limited" : "upstream_failed",
        });
        expect(answer.text).not.toContain(WALLET);
        expect(answer.text).not.toContain(FAKE_COINGECKO_KEY);
        expect(answer.text).not.toContain(RPC_SECRET);
      },
    );

    it.each([
      ["getTransaction fails", "getTransaction", { swapsWithoutNetworkFee: 3, swapsMultiplierNotRead: 0 }],
      ["every call fails", "", { swapsWithoutNetworkFee: 1, swapsMultiplierNotRead: 3 }],
    ])(
      "keeps the report when the RPC fails (%s), with the fee unavailable and the swaps of unread mints out of the totals, and never shows its key",
      async (_name, failing, expected) => {
        installUpstreams({
          [hosts.coingecko]: market,
          [hosts.angler]: market,
          [hosts.rpc]: (call) =>
            call.body?.includes(failing) ? jsonResponse({ error: `bad key ${RPC_SECRET}` }, 500) : market(call),
        });
        const answer = await report(WALLET);
        expect(answer.status).toBe(200);
        expect(walletReportSchema.parse(answer.body).totals).toMatchObject(expected);
        expect(answer.text).not.toContain(RPC_SECRET);
      },
    );

    it("says how many swaps lack their fee when the RPC rate limits the reads, and reads them on the next load", async () => {
      let limited = true;
      installUpstreams({
        [hosts.coingecko]: market,
        [hosts.angler]: market,
        [hosts.rpc]: (call) =>
          limited && call.body?.includes("getTransaction") ? jsonResponse({}, 429) : market(call),
      });
      const first = walletReportSchema.parse((await report(WALLET)).body);
      expect(first.totals).toMatchObject({ swapsWithoutNetworkFee: 3, swapsNetworkFeeRpcLimited: 3 });

      limited = false;
      const second = walletReportSchema.parse((await report(WALLET)).body);
      expect(second.totals).toMatchObject({ swapsWithoutNetworkFee: 0, swapsNetworkFeeRpcLimited: 0 });
    });
  });
});

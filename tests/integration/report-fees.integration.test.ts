import { beforeEach, describe, expect, it, vi } from "vitest";
import { walletReportSchema } from "@/lib/report/ingest/report-schema";
import { NOW, route, WALLET } from "@/tests/support/report-stub";
import { reportEnv } from "@/tests/support/report-env";
import { FAKE_COINGECKO_KEY } from "./support/env";
import { installUpstreams, jsonResponse, type UpstreamCall } from "./support/fake-upstream";
import { answerOf, getRequest, loadRoute } from "./support/routes";

const hosts = {
  coingecko: new URL(reportEnv.COINGECKO_PRO_BASE_URL).hostname,
  angler: new URL(reportEnv.ANGLER_API_BASE_URL).hostname,
  rpc: new URL(reportEnv.SOLANA_RPC_URL).hostname,
};

const market = ({ url, body }: UpstreamCall) => jsonResponse(route(url, { body }));

function useReportEnv(fillRounds: number): void {
  for (const [key, value] of Object.entries({
    ...reportEnv,
    COINGECKO_API_KEY: FAKE_COINGECKO_KEY,
    REPORT_FEE_FILL_ROUNDS: String(fillRounds),
  })) {
    vi.stubEnv(key, value);
  }
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("a report whose network fees the Solana RPC limited", () => {
  it("answers at once without them, reads them in the background, and fills in the total on the second read without reading the wallet's trades again", async () => {
    useReportEnv(3);
    let limited = true;
    const { calls } = installUpstreams({
      [hosts.coingecko]: market,
      [hosts.angler]: market,
      [hosts.rpc]: (call) => (limited && call.body?.includes("getTransaction") ? jsonResponse({}, 429) : market(call)),
    });
    const { GET } = await loadRoute("report/[wallet]");
    const read = async () =>
      walletReportSchema.parse(
        (
          await answerOf(
            await GET(getRequest(`/api/report/${WALLET}`), { params: Promise.resolve({ wallet: WALLET }) }),
          )
        ).body,
      );

    const first = await read();
    expect(first.totals.transactionsNetworkFeeRpcLimited).toBeGreaterThan(0);
    expect(first.feesFilling).toBe(true);
    const tradeReads = () => calls.filter((call) => call.url.pathname.endsWith("/trades")).length;
    const readsBefore = tradeReads();

    limited = false;
    await vi.waitFor(async () => {
      const next = await read();
      expect(next.feesFilling).toBe(false);
      expect(next.totals.transactionsNetworkFeeRpcLimited).toBe(0);
    });
    const second = await read();
    expect(second.totals.swapsWithoutNetworkFee).toBe(0);
    expect(second.totals.overall.networkFee).not.toBe(first.totals.overall.networkFee);
    // The fill builds the report again from the answers it kept: the wallet's trades are not asked again.
    expect(readsBefore).toBeGreaterThan(0);
    expect(tradeReads()).toBe(readsBefore);
  });

  it("is rebuilt by the next request, not by the background, when the fill is off", async () => {
    useReportEnv(0);
    installUpstreams({
      [hosts.coingecko]: market,
      [hosts.angler]: market,
      [hosts.rpc]: (call) => (call.body?.includes("getTransaction") ? jsonResponse({}, 429) : market(call)),
    });
    const { GET } = await loadRoute("report/[wallet]");
    const answer = await answerOf(
      await GET(getRequest(`/api/report/${WALLET}`), { params: Promise.resolve({ wallet: WALLET }) }),
    );
    expect(walletReportSchema.parse(answer.body)).toMatchObject({ feesFilling: false });
  });
});

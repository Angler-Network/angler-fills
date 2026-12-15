import { afterEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "@/lib/config/config";
import { reportEnv } from "@/tests/support/report-env";
import { buildWalletReport } from "../build-report";
import { walletReportSchema } from "../../schema/report-schema";
import { config, NOW, stubNetwork, WALLET } from "@/tests/support/report-stub";

afterEach(() => vi.unstubAllGlobals());

describe("latency", () => {
  it("is unavailable, and the report still builds, without an Angler key", async () => {
    stubNetwork();
    const report = walletReportSchema.parse(await buildWalletReport(WALLET, config, NOW));
    expect(report.latency).toEqual({ status: "unavailable", reason: "no_angler_key" });
    expect(report.sources.news.provider).toBe("angler");
  });

  it("joins the article to each swap of the listed token and lists every other swap", async () => {
    const fetchMock = stubNetwork();
    const withNews = parseConfig({
      ...reportEnv,
      COINGECKO_API_KEY: "fakefakefakefake",
      ANGLER_API_KEY: "fakefakefake",
    });
    const report = walletReportSchema.parse(await buildWalletReport(WALLET, withNews, NOW));

    expect(report.latency.status).toBe("ready");
    if (report.latency.status !== "ready") return;
    // t1 and t4 buy the listed token, t3 swaps two quote assets, t5 has no market price.
    expect(report.latency.swaps.map((entry) => entry.status)).toEqual([
      "matched",
      "quote_swap",
      "matched",
      "swap_not_priced",
    ]);
    // 100 USDC for 49 tokens priced $2 at publication: 100 - 49 x 2. The same for 50 USDC and 24 tokens: 50 - 24 x 2.
    expect(report.latency.swaps.flatMap((entry) => (entry.status === "matched" ? [entry.delayCostUsd] : []))).toEqual([
      "2",
      "2",
    ]);
    expect(report.latency.totals).toMatchObject({
      swapsWithNews: 2,
      totalDelayCostUsd: "4",
      medianDelaySeconds: "1830",
    });
    const news = fetchMock.mock.calls.filter(([url]) => new URL(String(url)).pathname.endsWith("/v1/news"));
    expect(news).toHaveLength(1);
  });
});

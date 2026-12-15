import { describe, expect, it } from "vitest";
import { sampleReport } from "@/tests/support/report-sample";
import { headlineMeta, landingMeta, reportMeta, swapMeta } from "./page-texts";

const WALLET = "FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS";
const PROVENANCE = {
  source: "s",
  endpoint: "e",
  readAt: "2026-12-11T10:00:00.000Z",
  mode: "live",
  cacheSeconds: 60,
} as const;

describe("reportMeta", () => {
  it("states what the wallet paid when the report is cached, and no figure when it is not", () => {
    const report = sampleReport();
    const { overall } = report.totals;
    const cached = reportMeta(WALLET, report);
    expect(cached.title).toMatch(/^Execution report for FapK…pBxS: paid \$[\d,.]+ \(\d+\.\d\d%\) on \d+ swaps$/);
    expect(cached.title).toContain(`on ${overall.swaps} swap`);
    expect(cached.heading).toBe("Execution report for FapK…pBxS");
    expect(cached.description).toContain(`read ${report.provenance.coingecko.readAt.slice(0, 10)}`);

    const none = reportMeta(WALLET, undefined);
    expect(none).toMatchObject({ title: "Execution report for FapK…pBxS", figure: null });
    expect(none.description).not.toMatch(/\$\d/);
  });

  it("gives no figure for a report with no swap to total", () => {
    const report = sampleReport();
    const empty = { ...report, totals: { ...report.totals, overall: { ...report.totals.overall, swaps: 0 } } };
    expect(reportMeta(WALLET, empty).figure).toBeNull();
  });
});

describe("the other pages", () => {
  it.each([
    [
      "the swap page names the token and its pool",
      swapMeta({ symbol: "JUP", poolName: "JUP / SOL", liquidityUsd: "4200000", readAt: "2026-12-12T09:00:00.000Z" }),
      "Swap JUP with the cost shown first",
      ["$4.20M", "read 2026-12-12"],
    ],
    ["the swap page without a token facts", swapMeta(null), "Swap a Solana token with the cost shown first", []],
    ["the headline page", headlineMeta(180), "Headline orders: backtest a news rule on Solana", ["last 180 days"]],
    [
      "the landing page with its finding",
      landingMeta({
        symbol: "JUP",
        medianMoveBps: "-12.5",
        medianCostBps: "31",
        holdingMinutes: 60,
        sizeUsd: "1000",
        n: 40,
        edgeVerdict: "no_edge",
        from: "2026-06-14T00:00:00.000Z",
        to: "2026-12-11T00:00:00.000Z",
        provenance: PROVENANCE,
        newsProvenance: PROVENANCE,
        costQuotedAt: null,
      }),
      "Angler Fills: Trade the headline. Keep the move.",
      ["−0.13%", "0.31% round-trip cost", "40 headlines", "news to 2026-12-11"],
    ],
    [
      "the landing page without a finding",
      landingMeta(null),
      "Angler Fills: Trade the headline. Keep the move.",
      ["News-triggered orders"],
    ],
  ])("%s", (_name, meta, title, parts) => {
    expect(meta.title).toBe(title);
    for (const part of parts) expect(meta.description).toContain(part);
  });
});

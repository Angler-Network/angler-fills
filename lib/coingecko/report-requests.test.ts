import { describe, expect, it } from "vitest";
import { sampleAddress } from "@/lib/test/solana-samples";
import { fixtureName, requestKey } from "./request";
import { reportWalletTradesRequest, swapMarketRequests, walletWindow } from "./report-requests";

const wallet = sampleAddress(3);
const pool = sampleAddress(4);
const now = new Date(Date.UTC(2026, 11, 8, 7, 10, 42));

describe("report requests", () => {
  it("takes the wallet window from the last 29 days, to the minute", () => {
    expect(walletWindow(now)).toEqual({ from: "2026-11-09T07:10", to: "2026-12-08T07:10" });
  });

  it("pins the request key, so a change of the request is a visible change of the fixture", () => {
    const request = reportWalletTradesRequest("solana", {
      address: wallet,
      window: walletWindow(now),
      includeAnomalous: false,
    });
    expect(requestKey(request)).toBe(
      `/onchain/networks/solana/wallets/${wallet}/trades?from=2026-11-09T07%3A10&per_page=100&to=2026-12-08T07%3A10`,
    );
  });

  it("sends include_anomalous only when it is true, and gives the recorder and the report one file name", () => {
    const window = walletWindow(now);
    const plain = reportWalletTradesRequest("solana", { address: wallet, window, includeAnomalous: false });
    const withAnomalous = reportWalletTradesRequest("solana", { address: wallet, window, includeAnomalous: true });
    expect(requestKey(plain)).not.toContain("include_anomalous");
    expect(requestKey(withAnomalous)).toContain("include_anomalous=true");
    expect(fixtureName(plain)).not.toBe(fixtureName(withAnomalous));
    expect(fixtureName(plain)).toBe(
      fixtureName(
        reportWalletTradesRequest("solana", { address: wallet, window: { ...window }, includeAnomalous: false }),
      ),
    );
  });

  it("builds the swap market requests once for a swap, whatever the second of the swap", () => {
    const options = { gapMinutes: 15, solMint: sampleAddress(5) };
    const at = (second: number) =>
      swapMarketRequests(
        "solana",
        { poolAddress: pool, timestamp: Date.UTC(2026, 11, 8, 7, 10, second) / 1000 },
        options,
      );
    const a = at(2);
    const b = at(58);
    for (const key of ["pool", "baseCandles", "quoteCandles", "solCandles"] as const) {
      expect(fixtureName(a[key])).toBe(fixtureName(b[key]));
    }
    expect(requestKey(a.baseCandles)).toContain("token=base");
    expect(requestKey(a.quoteCandles)).toContain("token=quote");
    expect(requestKey(a.baseCandles)).toContain("limit=31");
  });
});

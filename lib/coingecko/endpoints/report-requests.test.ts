import { describe, expect, it } from "vitest";
import { sampleAddress } from "@/tests/support/solana-samples";
import { fixtureName, requestKey } from "../request";
import { minuteWindowAround } from "./ohlcv";
import { poolCandlesRequest, reportWalletTradesRequest, solPoolsRequest, walletWindow } from "./report-requests";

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

  it("reads the candles of a pool from one window, whatever the second of the swap", () => {
    const at = (second: number, token: string) =>
      poolCandlesRequest(
        "solana",
        { poolAddress: pool, token },
        minuteWindowAround(Date.UTC(2026, 11, 8, 7, 10, second) / 1000, 15),
      );
    expect(fixtureName(at(2, "base"))).toBe(fixtureName(at(58, "base")));
    expect(requestKey(at(2, "base"))).toContain("token=base");
    expect(requestKey(at(2, "quote"))).toContain("token=quote");
    expect(requestKey(at(2, "base"))).toContain("limit=31");
    const published = Date.UTC(2026, 11, 8, 9, 59, 55) / 1000;
    expect(
      requestKey(poolCandlesRequest("solana", { poolAddress: pool, token: wallet }, minuteWindowAround(published, 15))),
    ).toBe(
      `/onchain/networks/solana/pools/${pool}/ohlcv/minute?aggregate=1&before_timestamp=${Date.UTC(2026, 11, 8, 10, 14, 0) / 1000}&currency=usd&limit=31&token=${wallet}`,
    );
  });

  it("reads the SOL pool list with the same request as the spot screen", () => {
    const solMint = sampleAddress(5);
    expect(requestKey(solPoolsRequest("solana", solMint))).toBe(
      `/onchain/networks/solana/tokens/${solMint}/pools?include=base_token%2Cquote_token%2Cdex`,
    );
  });
});

import { describe, expect, it, vi } from "vitest";
import { sampleSignature } from "@/lib/test/solana-samples";
import { networkFeesByTrade } from "./network-fees";
import { walletTrade } from "./test-fixtures";

describe("networkFeesByTrade", () => {
  it("marks the later trades of a transaction, which keep its lamports but do not add the fee", async () => {
    const readFee = vi.fn(async (signature: string) => (signature === sampleSignature(1) ? "5000" : "9000"));
    const trades = [
      walletTrade({ id: "a", txHash: sampleSignature(1) }),
      walletTrade({ id: "b", txHash: sampleSignature(2) }),
      walletTrade({ id: "c", txHash: sampleSignature(1) }),
    ];
    await expect(networkFeesByTrade(trades, readFee, 2)).resolves.toEqual([
      { lamports: "5000", countedOnAnotherSwap: false },
      { lamports: "9000", countedOnAnotherSwap: false },
      { lamports: "5000", countedOnAnotherSwap: true },
    ]);
    expect(readFee).toHaveBeenCalledTimes(2);
  });

  it("leaves every trade of an unreadable transaction without a fee", async () => {
    const trades = [walletTrade({ id: "a" }), walletTrade({ id: "b" })];
    await expect(networkFeesByTrade(trades, async () => null, 2)).resolves.toMatchObject([
      { lamports: null },
      { lamports: null },
    ]);
  });
});

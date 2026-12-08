import { describe, expect, it, vi } from "vitest";
import { sampleSignature } from "@/lib/test/solana-samples";
import { byTransaction } from "./by-transaction";
import { walletTrade } from "./test-fixtures";

describe("byTransaction", () => {
  it("reads each transaction once and gives its whole fee to every trade of it", async () => {
    const readFee = vi.fn(async (signature: string) => (signature === sampleSignature(1) ? "5000" : "9000"));
    const trades = [
      walletTrade({ id: "a", txHash: sampleSignature(1) }),
      walletTrade({ id: "b", txHash: sampleSignature(2) }),
      walletTrade({ id: "c", txHash: sampleSignature(1) }),
    ];
    await expect(byTransaction(trades, readFee, 2)).resolves.toEqual(["5000", "9000", "5000"]);
    expect(readFee).toHaveBeenCalledTimes(2);
  });

  it("gives null to every trade of an unreadable transaction", async () => {
    const trades = [walletTrade({ id: "a" }), walletTrade({ id: "b" })];
    await expect(byTransaction(trades, async () => null, 2)).resolves.toEqual([null, null]);
  });
});

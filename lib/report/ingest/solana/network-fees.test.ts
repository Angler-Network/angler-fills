import { describe, expect, it, vi } from "vitest";
import type { NetworkFeeRead } from "@/lib/solana/transaction/network-fee-read";
import { sampleSignature } from "@/tests/support/solana-samples";
import { networkFeesByTrade } from "./network-fees";
import { walletTrade } from "@/tests/support/report-fixtures";

describe("networkFeesByTrade", () => {
  it("reads each transaction once and gives its read to every trade of it, limited ones included", async () => {
    const reads: Record<string, NetworkFeeRead> = {
      [sampleSignature(1)]: { status: "read", lamports: "5000", tokenChanges: [], signatureCount: 1 },
      [sampleSignature(2)]: { status: "rpc_limited" },
    };
    const readFee = vi.fn(async (signature: string) => reads[signature] ?? { status: "not_read" as const });
    const trades = [
      walletTrade({ id: "a", txHash: sampleSignature(1) }),
      walletTrade({ id: "b", txHash: sampleSignature(2) }),
      walletTrade({ id: "c", txHash: sampleSignature(1) }),
    ];
    await expect(networkFeesByTrade(trades, readFee, 2)).resolves.toEqual([
      { status: "read", lamports: "5000", tokenChanges: [], signatureCount: 1 },
      { status: "rpc_limited" },
      { status: "read", lamports: "5000", tokenChanges: [], signatureCount: 1 },
    ]);
    expect(readFee).toHaveBeenCalledTimes(2);
  });
});

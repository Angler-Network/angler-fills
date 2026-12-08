import { describe, expect, it } from "vitest";
import { sampleAddress, sampleSignature } from "@/lib/test/solana-samples";
import { toSwap } from "./swap-mapper";
import { SWAP_TIMESTAMP, walletTrade } from "./test-fixtures";

describe("toSwap", () => {
  it("sells the from token and buys the to token, with the amounts as Coingecko sent them", () => {
    const trade = walletTrade({ fromTokenAmount: "100.250", toTokenAmount: "0.000049" });
    expect(toSwap(trade, { status: "read", lamports: "5000", tokenChanges: [] })).toEqual({
      txSignature: sampleSignature(1),
      poolAddress: sampleAddress(10),
      dex: "orca",
      timestamp: SWAP_TIMESTAMP,
      sold: { address: sampleAddress(20), amount: "100.250" },
      bought: { address: sampleAddress(21), amount: "0.000049" },
      executedSoldPriceUsd: "1.0001",
      executedBoughtPriceUsd: "2.04",
      networkFeeLamports: "5000",
      networkFeeRpcLimited: false,
      networkFeeCountedOnAnotherSwap: false,
    });
  });

  it("keeps the executed prices as shown values", () => {
    const swap = toSwap(walletTrade({ priceFromInUsd: null, priceToInUsd: null }), { status: "not_read" });
    expect(swap.executedSoldPriceUsd).toBeNull();
    expect(swap.executedBoughtPriceUsd).toBeNull();
  });

  it.each([
    { read: { status: "not_read" } as const, limited: false },
    { read: { status: "rpc_limited" } as const, limited: true },
  ])("has no lamports and limited=$limited for a fee that is $read.status", ({ read, limited }) => {
    expect(toSwap(walletTrade(), read)).toMatchObject({ networkFeeLamports: null, networkFeeRpcLimited: limited });
  });
});

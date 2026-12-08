import { describe, expect, it } from "vitest";
import { sampleAddress, sampleSignature } from "@/lib/test/solana-samples";
import { swap as costSwap } from "../test-helpers";
import { NO_FEE } from "./network-fees";
import { toSwap } from "./swap-mapper";
import { SWAP_TIMESTAMP, walletTrade } from "./test-fixtures";

describe("toSwap", () => {
  it("sells the from token and buys the to token, with the amounts as Coingecko sent them", () => {
    const trade = walletTrade({ fromTokenAmount: "100.250", toTokenAmount: "0.000049" });
    expect(toSwap(trade, { lamports: "5000", countedOnAnotherSwap: false })).toEqual({
      txSignature: sampleSignature(1),
      poolAddress: sampleAddress(10),
      dex: "orca",
      timestamp: SWAP_TIMESTAMP,
      sold: { address: sampleAddress(20), amount: "100.250" },
      bought: { address: sampleAddress(21), amount: "0.000049" },
      executedSoldPriceUsd: "1.0001",
      executedBoughtPriceUsd: "2.04",
      networkFeeLamports: "5000",
      networkFeeCountedOnAnotherSwap: false,
    });
  });

  it("keeps the executed prices as shown values and an unknown fee as null", () => {
    const swap = toSwap(walletTrade({ priceFromInUsd: null, priceToInUsd: null }), NO_FEE);
    expect(swap.executedSoldPriceUsd).toBeNull();
    expect(swap.executedBoughtPriceUsd).toBeNull();
    expect(swap.networkFeeLamports).toBeNull();
  });

  it("gives the type the report math takes", () => {
    const mapped: ReturnType<typeof costSwap> = toSwap(walletTrade(), NO_FEE);
    expect(mapped.timestamp).toBe(SWAP_TIMESTAMP);
  });
});

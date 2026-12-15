import { describe, expect, it } from "vitest";
import type { PoolTrade } from "@/lib/coingecko/endpoints/pool-trades";
import type { WalletTrade } from "@/lib/coingecko/endpoints/wallet-trades";
import {
  countLongTailSwaps,
  isDemoWallet,
  isHighFrequency,
  isMajorsTrader,
  preferFit,
  rankBusiest,
  rankCandidates,
  rankRegulars,
  summarizeWallet,
} from "./wallet";

function walletTrade(from: string, to: string, poolDex: string, poolAddress = "pool"): WalletTrade {
  return { poolDex, poolAddress, fromTokenAddress: from, toTokenAddress: to } as WalletTrade;
}

function poolTrade(txFromAddress: string, isAnomalous = false): PoolTrade {
  return { txFromAddress, isAnomalous } as PoolTrade;
}

describe("summarizeWallet", () => {
  it("does not count the counter asset as a traded token", () => {
    const trades = [
      walletTrade("SOL", "BONK", "raydium"),
      walletTrade("WIF", "SOL", "orca"),
      walletTrade("SOL", "BONK", "raydium"),
    ];
    expect(summarizeWallet(trades)).toEqual({ swaps: 3, tokens: 2, dexes: 2 });
  });
});

describe("isDemoWallet", () => {
  const good = { swaps: 12, tokens: 3, dexes: 2 };

  it("accepts a human-sized wallet across two tokens and two dexes", () => {
    expect(isDemoWallet(good, true)).toBe(true);
  });

  it("rejects bots, thin wallets and wallets whose trades were cut off by paging", () => {
    expect(isDemoWallet({ ...good, swaps: 500 }, true)).toBe(false);
    expect(isDemoWallet({ ...good, swaps: 2 }, true)).toBe(false);
    expect(isDemoWallet({ ...good, tokens: 1 }, true)).toBe(false);
    expect(isDemoWallet({ ...good, dexes: 1 }, true)).toBe(false);
    expect(isDemoWallet(good, false)).toBe(false);
  });
});

describe("countLongTailSwaps", () => {
  const quoteAssets = ["SOL", "USDC"];
  const liquidity = new Map([
    ["thin", "50000"],
    ["deep", "90000000"],
  ]);

  it("counts a swap of a non-quote token in a thin pool", () => {
    const trades = [walletTrade("SOL", "BONK", "raydium", "thin"), walletTrade("SOL", "BONK", "raydium", "thin")];
    expect(countLongTailSwaps(trades, liquidity, quoteAssets)).toBe(2);
  });

  it("skips quote-only swaps, deep pools and pools with unknown liquidity", () => {
    const trades = [
      walletTrade("SOL", "USDC", "orca", "thin"),
      walletTrade("SOL", "BONK", "orca", "deep"),
      walletTrade("SOL", "BONK", "orca", "unknown"),
    ];
    expect(countLongTailSwaps(trades, liquidity, quoteAssets)).toBe(0);
  });
});

describe("rankCandidates", () => {
  it("puts wallets with fewer trades first, then the ones seen in more pools, and skips anomalous trades", () => {
    const samples = [
      { trades: [poolTrade("a"), poolTrade("b"), poolTrade("b"), poolTrade("c"), poolTrade("d", true)] },
      { trades: [poolTrade("a"), poolTrade("b"), poolTrade("d", true)] },
    ];
    expect(rankCandidates(samples)).toEqual(["c", "a", "b"]);
  });
});

describe("wallet selection", () => {
  const plain = { address: "first", longTailSwaps: 0 };
  const longTail = { address: "later", longTailSwaps: 2 };

  it("keeps the first fit when no candidate has a long-tail swap", () => {
    const best = [plain, { address: "second", longTailSwaps: 0 }].reduce<typeof plain | undefined>(
      preferFit,
      undefined,
    );
    expect(best).toBe(plain);
  });

  it("lets a later wallet with a long-tail swap beat the first fit", () => {
    const best = [plain, longTail].reduce<typeof plain | undefined>(preferFit, undefined);
    expect(best).toBe(longTail);
  });

  it("keeps the first of two wallets that both have a long-tail swap", () => {
    const other = { address: "other", longTailSwaps: 5 };
    expect(preferFit(longTail, other)).toBe(longTail);
  });
});

describe("isMajorsTrader", () => {
  const DAY = 86_400;
  const liquidity = new Map([
    ["deep", "5000000"],
    ["thin", "50000"],
  ]);
  const trades = (pools: string[], days: number) =>
    pools.map((poolAddress, index) => ({ poolAddress, timestamp: (index % days) * DAY }) as WalletTrade);

  it.each([
    ["a dozen swaps on four days, all in deep pools", Array(12).fill("deep"), 4, true, true],
    ["nine in ten in deep pools", [...Array(9).fill("deep"), "thin"], 4, true, true],
    ["half in a thin pool", [...Array(6).fill("deep"), ...Array(6).fill("thin")], 4, true, false],
    [
      "a pool whose liquidity is unknown is not a major's",
      [...Array(9).fill("deep"), ...Array(3).fill("unknown")],
      4,
      true,
      false,
    ],
    ["all on one day", Array(12).fill("deep"), 1, true, false],
    ["too few swaps", Array(5).fill("deep"), 4, true, false],
    ["a bot", Array(200).fill("deep"), 4, true, false],
    ["pages cut off", Array(12).fill("deep"), 4, false, false],
  ])("%s", (_name, pools, days, complete, expected) => {
    expect(isMajorsTrader(trades(pools, days), liquidity, complete)).toBe(expected);
  });
});

describe("high-frequency wallets", () => {
  it("fits from as many swaps as a report reads, and ranks the busiest sampled wallet first", () => {
    expect(isHighFrequency(200, 200)).toBe(true);
    expect(isHighFrequency(199, 200)).toBe(false);
    const samples = [
      { trades: [poolTrade("a"), poolTrade("b"), poolTrade("b"), poolTrade("c", true)] },
      { trades: [poolTrade("b"), poolTrade("a")] },
    ];
    expect(rankBusiest(samples)).toEqual(["b", "a"]);
    expect(rankRegulars(samples)).toEqual(["b", "a"]);
    expect(
      rankRegulars([{ trades: [poolTrade("once"), ...Array.from({ length: 13 }, () => poolTrade("bot"))] }]),
    ).toEqual([]);
  });
});

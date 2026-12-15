import { describe, expect, it } from "vitest";
import { parseDecimal } from "@/lib/shared/money";
import { deepestPool, mainPool, type RankablePool } from "@/lib/spot/pools/main-pool";
import { estimateTradeCost, realisedCost } from "./cost";
import { estimatePerLegBps, quotedSharesOf, sizedSwapOf, tradeCostOf } from "../quote-check/quote-check";
import type { JupiterQuote } from "@/lib/jupiter/schema";
import { RULE } from "@/tests/support/headline-helpers";

const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const LIMIT = "100";
const FEE = { networkFeeLamports: 5000, solPriceUsd: "58.34841069010849" };

type Listed = RankablePool & { address: string };

function jupPool(address: string, quote: string, reserveInUsd: string, volumeH24Usd: string, trades: number): Listed {
  return {
    address,
    baseToken: { address: JUP, coingeckoCoinId: "jupiter-exchange-solana" },
    quoteToken: { address: quote, coingeckoCoinId: quote === "USDC" ? "usd-coin" : "solana" },
    reserveInUsd,
    volumeH24Usd,
    transactionsH24: trades,
  };
}

// JUP's pools as Coingecko listed them on 13 December 2026, in its order: the busiest pool is a small one.
const JUP_POOLS = [
  jupPool("C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg", "SOL", "1384175.0392", "1155789.82", 1416),
  jupPool("C1MgLojNLWBKADvu9BHdtgzz1oZX4dZ5zGdGcgvvW8Wz", "SOL", "421394.2573", "830632.47", 10342),
  jupPool("Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW", "USDC", "57734.4217", "353914.68", 3266),
  jupPool("4Ui9QdDNuUaAGqCPcDSp191QrixLzQiLxJ1Gnqvz3szP", "USDC", "38750.4311", "146004.53", 10454),
];

// The live Jupiter quote of the same day for a $1,000 buy of JUP: 10.8 bps one way, the fee included.
const QUOTE = {
  valueInUsd: "999.9999999076509407852106186590709988096233622883448",
  sized: null,
  oneWay: {
    valueOutUsd: "998.92",
    priceCostUsd: "1.0793295732224049852106186590709988096233622883448",
    fillPriceUsd: "0.2",
    costBps: "10.7962131537555754044378482394333278386964219599554407954475",
    betterThanPriceBps: null,
  },
};

const rule = { ...RULE, token: JUP, maxCostBps: "100" };
const bps = (value: string) => parseDecimal(value).toNumber();

describe("the main pool of JUP", () => {
  it("is the deepest active pool, not the busiest small one", () => {
    // Active: at least a quarter of the busiest pool's 10,454 trades. The deep Meteora pool trades 1,416 times a day.
    const { pool } = mainPool(JUP_POOLS, JUP, { maxLiquidityToVolume: LIMIT, activeTradeShare: "0.25" });
    expect(pool?.address).toBe("C1MgLojNLWBKADvu9BHdtgzz1oZX4dZ5zGdGcgvvW8Wz");
  });
});

describe("the cost of a JUP trade", () => {
  it("on the busiest pool alone reads 491 bps a swap, 45 times the quote", () => {
    const [busiest] = [...JUP_POOLS].sort((a, b) => (b.transactionsH24 ?? 0) - (a.transactionsH24 ?? 0));
    expect(busiest?.address).toBe("4Ui9QdDNuUaAGqCPcDSp191QrixLzQiLxJ1Gnqvz3szP");
    const estimate = estimateTradeCost(
      rule,
      { address: "", liquidityUsd: busiest?.reserveInUsd ?? "" },
      {
        ...FEE,
        quotedImpact: null,
      },
    );
    expect(bps(estimatePerLegBps(estimate))).toBeCloseTo(490.8, 1);
  });

  it("on the deepest pool reads near the quote, and the round trip passes a 100 bps limit", () => {
    const deepest = deepestPool(JUP_POOLS, JUP, LIMIT);
    expect(deepest?.address).toBe("C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg");
    const estimate = estimateTradeCost(
      rule,
      { address: "", liquidityUsd: deepest?.reserveInUsd ?? "" },
      {
        ...FEE,
        quotedImpact: null,
      },
    );
    expect(estimate.impactSource).toBe("pool_model");
    expect(Math.abs(bps(estimatePerLegBps(estimate)) - bps(QUOTE.oneWay.costBps))).toBeLessThan(5);
    expect(bps(estimate.estimatedCostBps)).toBeLessThan(100);
  });

  it("with the quote counts the quote's cost on both swaps", () => {
    const deepest = deepestPool(JUP_POOLS, JUP, LIMIT);
    const estimate = estimateTradeCost(
      rule,
      { address: "", liquidityUsd: deepest?.reserveInUsd ?? "" },
      {
        ...FEE,
        quotedImpact: quotedSharesOf(QUOTE).entry,
      },
    );
    expect(estimate.impactSource).toBe("quote");
    expect(bps(estimatePerLegBps(estimate))).toBeCloseTo(bps(QUOTE.oneWay.costBps), 6);
    expect(bps(estimate.estimatedCostBps)).toBeCloseTo(2 * bps(QUOTE.oneWay.costBps), 6);
    // An exit 10% bigger pays the same share of its size.
    const realised = realisedCost(estimate, parseDecimal("1100"));
    expect(realised.exit.impactFraction).toBe(estimate.entry.impactFraction);
    expect(bps(realised.exit.impactUsd)).toBeCloseTo(1.1 * bps(estimate.entry.impactUsd), 9);
  });

  it("counts no price cost for a quote that fills better than the price", () => {
    const oneWay = { ...QUOTE.oneWay, priceCostUsd: "-0.5" };
    expect(quotedSharesOf({ valueInUsd: "1000", sized: null, oneWay })).toEqual({ entry: "0", exit: "0" });
  });
});

describe("each swap's cost from its quotes at size and at a reference", () => {
  const quote = (inAmount: string, outAmount: string) =>
    ({ inAmount, outAmount, routePlan: [{ swapInfo: { label: "Meteora DLMM" } }] }) as unknown as JupiterQuote;

  it("prices the entry and the exit apart, each against its own reference, with no Coingecko price", () => {
    // Live 13 December: $1,000 USDC buys 4,790.83 JUP where $1 buys 4.798215: 15.4 bps. Selling the 4,790.83 JUP back
    // returns 995.1 USDC where 4.790831 JUP return 0.998 USDC: 29.1 bps.
    const entry = sizedSwapOf(quote("1000000000", "4790831350"), quote("1000000", "4798215"));
    const exit = sizedSwapOf(quote("4790831350", "995100000"), quote("4790831", "998000"));
    const sized = { referenceUsd: "1", entry, exit };
    const shares = quotedSharesOf({ valueInUsd: "1000", sized, oneWay: null });
    expect(bps(entry.costBps)).toBeCloseTo(15.389, 2);
    expect(bps(exit.costBps)).toBeCloseTo(29.06, 1);
    // Against the arrival mid of the two $1 quotes (one each way) the route's pool fees and spread are 2.31 bps a swap:
    // 17.69 and 31.36 bps, 49.06 together, next to the 49 bps of the direct round trip (1,000 USDC in, 995.1 back).
    expect(bps(shares.entry) * 10000).toBeCloseTo(15.389 + 2.309, 2);
    expect(bps(shares.exit) * 10000).toBeCloseTo(31.361, 2);
    expect((bps(shares.entry) + bps(shares.exit)) * 10000).toBeCloseTo(49.0555, 3);
    const estimate = estimateTradeCost(
      rule,
      { address: "", liquidityUsd: "1000000" },
      { ...FEE, quotedImpact: shares.entry, quotedExitImpact: shares.exit },
    );
    expect(estimate.exit.impactFraction).toBe(shares.exit);

    // One cost: each swap against the mid plus one network fee of $0.29 (2.9 bps) per swap.
    const cost = tradeCostOf({ valueInUsd: "1000", networkFeeUsd: "0.29", oneWay: QUOTE.oneWay }, sized, "2");
    expect(cost.method).toBe("sized_quotes");
    expect(bps(cost.roundTripBps)).toBeCloseTo(49.0555 + 2 * 2.9, 3);
    expect(bps(cost.entryBps)).toBeCloseTo(17.694 + 2.9, 2);
    expect(bps(cost.exitBps)).toBeCloseTo(31.361 + 2.9, 2);
    expect(bps(cost.roundTripBps)).toBeCloseTo(bps(cost.entryBps) + bps(cost.exitBps), 9);
    expect(bps(cost.routeBps ?? "NaN")).toBeCloseTo(4.61, 2);
    expect(cost.repeatBps).toBe("2");
  });

  it("falls back to the one-way cost against Coingecko's price on both swaps, and says so", () => {
    const cost = tradeCostOf({ valueInUsd: "1000", networkFeeUsd: null, oneWay: QUOTE.oneWay }, null, "2");
    expect(cost).toMatchObject({ method: "one_way_against_coingecko", networkFeeBps: "0" });
    expect(cost.entryBps).toBe(cost.exitBps);
    expect(bps(cost.roundTripBps)).toBeCloseTo(2 * bps(QUOTE.oneWay.costBps), 9);
  });

  it("counts a size that gets a better rate than the reference as no cost", () => {
    const swap = sizedSwapOf(quote("1000", "2010"), quote("1", "2"));
    expect(swap.costBps).toBe("0");
    expect(bps(swap.impactBps)).toBeCloseTo(-50, 6);
  });
});

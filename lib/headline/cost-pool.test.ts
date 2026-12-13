import { describe, expect, it } from "vitest";
import { parseDecimal } from "@/lib/money";
import { deepestPool, mainPool, type RankablePool } from "@/lib/spot/main-pool";
import { estimateTradeCost, realisedCost } from "./cost";
import { estimatePerLegBps, quotedImpactOf } from "./quote-check";
import { RULE } from "./test-helpers";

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
  priceCostUsd: "1.0793295732224049852106186590709988096233622883448",
  costBps: "10.7962131537555754044378482394333278386964219599554407954475",
};

const rule = { ...RULE, token: JUP, maxCostBps: "100" };
const bps = (value: string) => parseDecimal(value).toNumber();

describe("the cost of a JUP trade", () => {
  it("on the busiest pool alone reads 491 bps a swap, 45 times the quote", () => {
    const busiest = mainPool(JUP_POOLS, JUP, LIMIT).pool;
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
    expect(Math.abs(bps(estimatePerLegBps(estimate)) - bps(QUOTE.costBps))).toBeLessThan(5);
    expect(bps(estimate.estimatedCostBps)).toBeLessThan(100);
  });

  it("with the quote counts the quote's cost on both swaps", () => {
    const deepest = deepestPool(JUP_POOLS, JUP, LIMIT);
    const estimate = estimateTradeCost(
      rule,
      { address: "", liquidityUsd: deepest?.reserveInUsd ?? "" },
      {
        ...FEE,
        quotedImpact: quotedImpactOf(QUOTE),
      },
    );
    expect(estimate.impactSource).toBe("quote");
    expect(bps(estimatePerLegBps(estimate))).toBeCloseTo(bps(QUOTE.costBps), 6);
    expect(bps(estimate.estimatedCostBps)).toBeCloseTo(2 * bps(QUOTE.costBps), 6);
    // An exit 10% bigger pays the same share of its size.
    const realised = realisedCost(estimate, parseDecimal("1100"));
    expect(realised.exit.impactFraction).toBe(estimate.entry.impactFraction);
    expect(bps(realised.exit.impactUsd)).toBeCloseTo(1.1 * bps(estimate.entry.impactUsd), 9);
  });

  it("counts no price cost for a quote that fills better than the price", () => {
    expect(quotedImpactOf({ valueInUsd: "1000", priceCostUsd: "-0.5" })).toBe("0");
  });
});

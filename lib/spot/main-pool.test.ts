import { describe, expect, it } from "vitest";
import {
  deepestPool,
  isQuoteSide,
  liquidityNotCredible,
  mainPool,
  rankPools,
  type RankablePool,
  tableOrder,
} from "./main-pool";

const MINT = "MINT";
const LIMIT = "100";
const RULE = { maxLiquidityToVolume: LIMIT, activeTradeShare: "0.25" };

type Overrides = Partial<RankablePool> & { name: string };

/** A pool of MINT / LISTED with 1,000,000 of liquidity and 100,000 of volume, which is credible. */
function pool({ name, ...overrides }: Overrides): RankablePool & { name: string } {
  return {
    name,
    baseToken: { address: MINT, coingeckoCoinId: "token" },
    quoteToken: { address: "LISTED", coingeckoCoinId: "coin" },
    reserveInUsd: "1000000",
    volumeH24Usd: "100000",
    transactionsH24: 10,
    ...overrides,
  };
}

const names = (pools: readonly { name: string }[]) => pools.map((entry) => entry.name);

describe("liquidityNotCredible", () => {
  it.each([
    ["1.64 billion of liquidity on 7.7 million of volume", "1640000000", "7700000", true],
    ["14 million of liquidity on 61 million of volume", "14000000", "61000000", false],
    ["exactly the limit times the volume", "10000", "100", false],
    ["a cent over the limit times the volume", "10000.01", "100", true],
    ["liquidity and no volume at all", "5000", "0", true],
    ["no liquidity", "0", "0", false],
    ["no volume figure: it cannot be judged", "5000", null, false],
  ])("%s", (_name, reserveInUsd, volumeH24Usd, expected) => {
    expect(liquidityNotCredible({ reserveInUsd, volumeH24Usd }, LIMIT)).toBe(expected);
  });

  it("does not rate a pool with no liquidity figure", () => {
    expect(liquidityNotCredible({ reserveInUsd: null, volumeH24Usd: "1" }, LIMIT)).toBe(false);
  });
});

describe("rankPools", () => {
  const cases: [name: string, pools: RankablePool[], order: string[]][] = [
    [
      "the pool with the most trades first, not the first one or the deepest",
      [pool({ name: "deep", transactionsH24: 1100 }), pool({ name: "busy", transactionsH24: 10220 })],
      ["busy", "deep"],
    ],
    [
      "equal trades keep Coingecko's order",
      [pool({ name: "first", transactionsH24: 5 }), pool({ name: "second", transactionsH24: 5 })],
      ["first", "second"],
    ],
    [
      "a pool with a trade count before one with none",
      [pool({ name: "none", transactionsH24: null }), pool({ name: "some", transactionsH24: 1 })],
      ["some", "none"],
    ],
    [
      "a pool whose liquidity is not credible after every pool whose is, however busy",
      [
        pool({ name: "monero", reserveInUsd: "1640000000", volumeH24Usd: "7700000", transactionsH24: 99999 }),
        pool({ name: "real", reserveInUsd: "14000000", volumeH24Usd: "61000000", transactionsH24: 5 }),
      ],
      ["real", "monero"],
    ],
    [
      "a pool with a listed coin on the other side before a look-alike's, however busy",
      [
        pool({ name: "look-alike", quoteToken: { address: "FAKE" }, transactionsH24: 9999 }),
        pool({ name: "real", transactionsH24: 1 }),
      ],
      ["real", "look-alike"],
    ],
    [
      "a pool where the token is the base side before one where it is the quote side, however busy",
      [
        pool({
          name: "launchpad",
          baseToken: { address: "OTHER", coingeckoCoinId: "other" },
          quoteToken: { address: MINT, coingeckoCoinId: "token" },
          transactionsH24: 99999,
        }),
        pool({ name: "base", transactionsH24: 1 }),
      ],
      ["base", "launchpad"],
    ],
  ];
  it.each(cases)("%s", (_name, pools, order) => {
    expect(names(rankPools(pools as (RankablePool & { name: string })[], MINT, RULE))).toEqual(order);
  });

  it("does not change the list it is given", () => {
    const pools = [pool({ name: "a", transactionsH24: 1 }), pool({ name: "b", transactionsH24: 2 })];
    rankPools(pools, MINT, RULE);
    expect(names(pools)).toEqual(["a", "b"]);
  });
});

describe("rankPools by depth among active pools", () => {
  it.each([
    [
      "a deep active pool before a small busier one",
      [
        pool({ name: "small busy", reserveInUsd: "38750", transactionsH24: 10454 }),
        pool({ name: "deep active", reserveInUsd: "421394", transactionsH24: 10342 }),
      ],
      ["deep active", "small busy"],
    ],
    [
      "an active pool before a deeper quiet one",
      [
        pool({ name: "deep quiet", reserveInUsd: "1384175", transactionsH24: 1416 }),
        pool({ name: "active", reserveInUsd: "421394", transactionsH24: 10342 }),
      ],
      ["active", "deep quiet"],
    ],
    [
      "a pool at exactly the active share as active",
      [
        pool({ name: "busiest", reserveInUsd: "100", transactionsH24: 100 }),
        pool({ name: "quarter", reserveInUsd: "200", transactionsH24: 25 }),
      ],
      ["quarter", "busiest"],
    ],
  ])("puts %s", (_name, pools, order) => {
    expect(names(rankPools(pools, MINT, RULE))).toEqual(order);
  });

  it("ranks a quote asset's pools on either side when the rule says any side", () => {
    // USDC: its deep pools list it second; a thin pool where it is the base side must not price it.
    const thinBase = pool({ name: "thin base", reserveInUsd: "5000", transactionsH24: 40 });
    const deepQuote = pool({
      name: "deep quote",
      baseToken: { address: "SOL", coingeckoCoinId: "solana" },
      quoteToken: { address: MINT, coingeckoCoinId: "usd-coin" },
      reserveInUsd: "30000000",
      volumeH24Usd: "90000000",
      transactionsH24: 90000,
    });
    expect(names(rankPools([thinBase, deepQuote], MINT, RULE))).toEqual(["thin base", "deep quote"]);
    expect(names(rankPools([thinBase, deepQuote], MINT, { ...RULE, quoteAssets: [] }))).toEqual([
      "deep quote",
      "thin base",
    ]);
  });
});

describe("mainPool", () => {
  it("is the first of the ranking, and says nothing when its other token is listed", () => {
    const pools = [pool({ name: "deep", transactionsH24: 1 }), pool({ name: "busy", transactionsH24: 9 })];
    const { pool: main, notice } = mainPool(pools, MINT, RULE);
    expect((main as { name: string }).name).toBe("busy");
    expect(notice).toBeUndefined();
  });

  it("takes a look-alike's pool, with the notice, when no pool has a listed coin on the other side", () => {
    const { pool: main, notice } = mainPool([pool({ name: "only", quoteToken: { address: "FAKE" } })], MINT, RULE);
    expect((main as { name: string }).name).toBe("only");
    expect(notice).toMatch(/links no pool of this token to a listed coin/);
  });

  it("has no pool and no notice for an empty list", () => {
    expect(mainPool([], MINT, RULE)).toEqual({ pool: undefined, notice: undefined });
  });
});

describe("rankPools for a quote asset", () => {
  const USDC = "USDC";
  const QUOTE_ASSETS = [USDC, "SOL", "USDT"];
  const usdcPool = (name: string, other: string, reserveInUsd: string) =>
    pool({
      name,
      baseToken: { address: other, coingeckoCoinId: "coin" },
      quoteToken: { address: USDC, coingeckoCoinId: "usd-coin" },
      reserveInUsd,
      volumeH24Usd: reserveInUsd,
    });

  it.each([
    [
      "SOL / USDC, not a deeper pool of another token (NBR / USDC priced USDC at 1.0024)",
      [usdcPool("NBR / USDC", "NBR", "9000000"), usdcPool("SOL / USDC", "SOL", "4000000")],
      "SOL / USDC",
    ],
    [
      "the deepest pool against a quote asset",
      [usdcPool("USDT / USDC", "USDT", "1000"), usdcPool("SOL / USDC", "SOL", "4000000")],
      "SOL / USDC",
    ],
    ["any pool when none is against a quote asset", [usdcPool("NBR / USDC", "NBR", "9000000")], "NBR / USDC"],
  ])("takes %s", (_name, pools, expected) => {
    expect(names(rankPools(pools, USDC, { ...RULE, quoteAssets: QUOTE_ASSETS }))[0]).toBe(expected);
  });
});

describe("isQuoteSide", () => {
  it("is true only for a pool where the token is the quote and not the base", () => {
    const base = pool({ name: "base" });
    const quote = pool({ name: "quote", baseToken: { address: "OTHER" }, quoteToken: { address: MINT } });
    const both = pool({ name: "both", baseToken: { address: MINT }, quoteToken: { address: MINT } });
    expect([isQuoteSide(base, MINT), isQuoteSide(quote, MINT), isQuoteSide(both, MINT)]).toEqual([false, true, false]);
  });
});

describe("deepestPool", () => {
  it.each([
    [
      "the deepest pool, not the busiest",
      [
        pool({ name: "busy", reserveInUsd: "38750", transactionsH24: 10454 }),
        pool({ name: "deep", reserveInUsd: "1384175" }),
      ],
      "deep",
    ],
    [
      "a pool where the token is the base side",
      [
        pool({
          name: "quote side",
          baseToken: { address: "OTHER", coingeckoCoinId: "o" },
          quoteToken: { address: MINT },
          reserveInUsd: "9000000",
        }),
        pool({ name: "base side", reserveInUsd: "100000" }),
      ],
      "base side",
    ],
    [
      "a pool with credible liquidity",
      [
        pool({ name: "not credible", reserveInUsd: "9000000", volumeH24Usd: "100" }),
        pool({ name: "credible", reserveInUsd: "100000" }),
      ],
      "credible",
    ],
    [
      "a pool with a listed coin on the other side",
      [
        pool({ name: "look-alike", quoteToken: { address: "FAKE" }, reserveInUsd: "9000000" }),
        pool({ name: "listed", reserveInUsd: "100000" }),
      ],
      "listed",
    ],
    ["none when no pool has a liquidity figure", [pool({ name: "unknown", reserveInUsd: null })], undefined],
  ])("takes %s", (_name, pools, expected) => {
    expect(deepestPool(pools, MINT, LIMIT)?.name).toBe(expected);
  });
});

describe("tableOrder", () => {
  it("keeps the main pool first and lists the others deepest first, a pool with no liquidity last", () => {
    // As JUP's list read on 13 December: the busy main pool, then a $1.39M pool that the trade count had put sixth.
    const ranked = [
      pool({ name: "main", reserveInUsd: "415000", transactionsH24: 10_000 }),
      pool({ name: "busy small", reserveInUsd: "58000", transactionsH24: 3_000 }),
      pool({ name: "unknown", reserveInUsd: null }),
      pool({ name: "deep quiet", reserveInUsd: "1390000", transactionsH24: 1_400 }),
      pool({ name: "mid", reserveInUsd: "39000" }),
    ];
    expect(names(tableOrder(ranked))).toEqual(["main", "deep quiet", "busy small", "mid", "unknown"]);
  });

  it("is empty for no pools", () => {
    expect(tableOrder([])).toEqual([]);
  });
});
